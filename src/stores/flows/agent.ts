import {
  agentPrompt,
  type Content,
  chatHistory,
  clientPlan,
  describeTool,
  formatCost,
  messageContent,
  readCliEvent,
} from "@/domain/claude";
import { claudeName } from "@/domain/claude-models";
import {
  type Attachment,
  bytesToContent,
  changedFiles,
  cleanPath,
  contentToBytes,
  type Files,
  isBinary,
  type Project,
  sameFiles,
} from "@/domain/project";
import { serverPlan } from "@/domain/server-plan";
import { SOFTWARE } from "@/domain/software";
import { type AgentRequest, host } from "@/lib/host";
import { abortError, cancellable, isAbort, sleep } from "../abort";
import { useAi } from "../ai";
import { addMessage, addSnapshot, getProject, writeFiles } from "../projects";
import type { Run } from "../run";
import { getSettings } from "../settings";
import { answerAsks } from "./agent-ask";
import type { AgentEvents } from "./claude-sdk";
import { showChangedFile } from "./show-changed-file";

/** Sitzungen von Claude Code, damit es sich an frühere Schritte erinnert. Gilt bis zum Beenden. */
const sessions = new Map<string, string>();

const LIVE_INTERVAL = 150;
const LIVE_LENGTH = 4000;

function agentRequest(project: Project): AgentRequest {
  const { id, name, sw, files } = project;
  const { srvPort, srvRam, srvFlat, eula, agentAccess } = getSettings();
  const plan = serverPlan(project);
  const allowed = plan.ok && (eula || plan.kind === "velocity");
  return {
    id,
    files,
    dist: SOFTWARE[sw].family === "minestom",
    fullAccess: agentAccess === "full",
    server: allowed
      ? {
          id,
          name,
          kind: plan.kind,
          ver: plan.ver,
          loader: plan.loader,
          java: plan.java,
          port: srvPort,
          ram: srvRam,
          online: false,
          flat: srvFlat,
          eula,
          files: plan.kind === "vanilla" ? files : {},
        }
      : null,
    serverError: plan.ok
      ? "Der Nutzer hat der Minecraft-EULA noch nicht zugestimmt. Bitte ihn, den Testserver einmal selbst über „Testen“ zu starten."
      : plan.error,
    client: clientPlan(project),
  };
}

/** Nimmt nur gültige Projektpfade an. Binärdateien und UTF-16 werden wie beim Import gelesen. */
function cleanFiles(files: Files): Files {
  const clean: Files = {};
  for (const [name, content] of Object.entries(files)) {
    const path = cleanPath(name);
    if (path)
      clean[path] = isBinary(content) ? bytesToContent(path, contentToBytes(content)) : content;
  }
  return clean;
}

async function runWithCli(
  projectId: string,
  request: { model: string; system: string; content: Content[] },
  history: ReturnType<typeof chatHistory>,
  { onText, onTool }: AgentEvents,
): Promise<{ cost: number; note: null }> {
  const session = history.length ? (sessions.get(projectId) ?? null) : null;
  const blocks = request.content.map((part) =>
    part.type === "text"
      ? part
      : {
          type: "image",
          source: { type: "base64", media_type: "image/jpeg", data: part.data },
        },
  );
  if (!session && history.length) {
    const before = history.map((m) => `${m.role === "user" ? "Nutzer" : "Du"}: ${m.text}`);
    blocks.unshift({ type: "text", text: `Bisheriges Gespräch:\n${before.join("\n\n")}` });
  }
  let error: string | null = null;
  let cost = 0;
  try {
    await host.claudeCliChat({ ...request, content: blocks, session }, (event) => {
      for (const update of readCliEvent(event)) {
        if (update.type === "session") sessions.set(projectId, update.id);
        else if (update.type === "text") onText(update.text);
        else if (update.type === "tool") onTool(update.name, update.input);
        else if (update.type === "end") ({ error, cost } = update);
      }
    });
    // Letzte Zeilen kommen auf einem anderen Weg als das Ende des Befehls
    await sleep(30);
  } catch (failure) {
    // Eine verlorene Sitzung soll nicht jede weitere Nachricht scheitern lassen
    sessions.delete(projectId);
    throw failure;
  }
  if (error) {
    sessions.delete(projectId);
    throw new Error(error);
  }
  return { cost, note: null };
}

/** Übernimmt den Arbeitsordner ins Projekt, auch nach „Stoppen“. */
async function collectFiles(projectId: string, before: Files): Promise<string[]> {
  const files = cleanFiles(await host.agentFiles());
  if (!getProject(projectId) || sameFiles(before, files)) return [];
  writeFiles(projectId, files);
  showChangedFile(projectId, before, files);
  return changedFiles(before, files);
}

/**
 * Lässt Claude mit Werkzeugen am Projekt arbeiten. Die letzte Chat-Nachricht muss die Aufgabe sein.
 * Liefert true, wenn sich Dateien geändert haben.
 */
export async function runAgent(
  run: Run,
  task: string,
  attachments: Attachment[],
): Promise<boolean> {
  const settings = getSettings();
  const { claudeModel: model, engine, claudeBudget, autoSnap } = settings;
  const start = run.project();
  const src = `KI-generiert • ${claudeName(model)}`;
  const history = chatHistory(start.chat.slice(0, -1));
  const request = {
    model,
    system: agentPrompt(start, settings),
    content: messageContent(task, attachments),
  };

  run.resetSteps({ plan: "done", code: "active" });
  if (autoSnap) addSnapshot(run.projectId, "Vor KI-Änderung");
  let answer = "";
  let status = "Denkt nach …";
  let nextUpdate = 0;
  const show = (force = false) => {
    if (!force && Date.now() < nextUpdate) return;
    nextUpdate = Date.now() + LIVE_INTERVAL;
    const text = answer.trim().slice(-LIVE_LENGTH);
    run.view({ live: { text: status ? `${text}\n\n*${status}*` : text, src } });
  };
  const events: AgentEvents = {
    onText: (text) => {
      if (text.trim()) status = "";
      answer += text;
      show();
    },
    onTool: (name, input) => {
      status = describeTool(name, input);
      run.log(status, "info");
      show(true);
    },
  };
  show(true);

  const stopAsks = answerAsks(run);
  const stopLogs = [host.onBuildLog, host.onMinecraftLog].map((listen) =>
    listen(({ line, kind }) => run.log(line, kind)),
  );
  let changed: string[] = [];
  let failure: unknown = null;
  let footer = "";
  try {
    await host.agentBegin(agentRequest(start));
    try {
      const work = async () => {
        if (engine === "claude-cli") return runWithCli(run.projectId, request, history, events);
        // Erst laden, wenn es gebraucht wird: Das SDK ist groß
        const { runWithSdk } = await import("./claude-sdk");
        const { signal } = run;
        return runWithSdk({ ...request, ...events, history, budget: claudeBudget, signal });
      };
      const { cost, note } = await cancellable(run.signal, work, host.agentCancel);
      const byPlan = engine === "claude-cli" && useAi.getState().cli?.auth === "claude.ai";
      footer = [note, byPlan ? "" : `*Diese Aufgabe: ${formatCost(cost)}*`]
        .filter(Boolean)
        .join("\n\n");
    } catch (error) {
      failure = error;
    }
    changed = await collectFiles(run.projectId, start.files);
  } finally {
    stopAsks();
    for (const stop of stopLogs) stop();
    await host.agentEnd();
    run.view({ live: null });
  }

  if (getProject(run.projectId)) {
    const text = [answer.trim().replace(/\n{3,}/g, "\n\n"), footer].filter(Boolean).join("\n\n");
    if (text || changed.length)
      addMessage(run.projectId, { role: "ai", text: text || "Dateien geändert.", src, changed });
    if (changed.length) addSnapshot(run.projectId, `KI: ${(task || "Anhänge").slice(0, 60)}`);
  }
  if (failure) throw isAbort(failure) ? abortError() : failure;
  run.steps({ code: changed.length ? "done" : "skip", review: "skip", fix: "skip" });
  return changed.length > 0;
}
