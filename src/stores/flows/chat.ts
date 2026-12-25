import { toast } from "sonner";
import { maxTaskLength } from "@/domain/ai-protocol";
import { usesClaude } from "@/domain/claude";
import { uid } from "@/domain/format";
import type { Attachment } from "@/domain/project";
import { FEATURES, type FeatureId } from "@/domain/templates";
import { isAiReady, useAi } from "../ai";
import { hideBanner, showBanner } from "../banner";
import { addTextAttachment, appendDraftText, clearDraft, getDraft } from "../composer";
import { addMessage, getProject, openProject, useProjects } from "../projects";
import { BUSY_MESSAGE, isRunning, startRun } from "../run";
import { serverProblem, useServer } from "../server";
import { getSettings } from "../settings";
import { runAiEdit } from "./ai-edit";
import { runTemplateEdit } from "./template-edit";

const CLAUDE_TASK_LENGTH = 100_000;

/** Ohne bereite KI bleibt der Text stehen und der Nutzer erfährt, was zu tun ist. */
function aiAvailable(projectId: string): boolean {
  if (isAiReady()) return true;
  const { setup, engine, message } = useAi.getState();
  const claude = usesClaude(getSettings());
  if (!claude && (setup || engine.state === "work"))
    toast.info(
      "Die KI wird gerade vorbereitet. Dein Text bleibt stehen, sende ihn gleich noch einmal.",
    );
  else
    showBanner({
      type: "warn",
      text: claude
        ? `${message} Dein Text bleibt stehen.`
        : "Dafür brauchst du die KI. Sie ist mit einem Klick eingerichtet, dein Text bleibt stehen.",
      action: { id: "setup", label: "KI einrichten" },
      projectId,
    });
  return false;
}

/** Sendet Text und Anhänge aus dem Eingabefeld des geöffneten Projekts. */
export async function sendMessage(): Promise<void> {
  const projectId = useProjects.getState().currentId;
  if (!projectId) return;
  const draft = getDraft(projectId);
  const text = draft.text.trim();
  if ((!text && !draft.attachments.length) || !canSend(projectId, text)) return;
  clearDraft(projectId);
  await send(projectId, text, draft.attachments);
}

function canSend(projectId: string, text: string): boolean {
  if (isRunning()) {
    toast.info(BUSY_MESSAGE);
    return false;
  }
  const { aiMode, profile } = getSettings();
  if (aiMode !== "ollama") return true;
  const max = usesClaude(getSettings()) ? CLAUDE_TASK_LENGTH : maxTaskLength(profile);
  if (text.length > max) {
    toast.error(
      `Deine Nachricht ist zu lang für die KI, möglich sind ${max.toLocaleString("de-DE")} Zeichen.`,
      {
        description: "Kürze sie oder hänge den Text als Datei an.",
      },
    );
    return false;
  }
  return aiAvailable(projectId);
}

async function send(projectId: string, text: string, attachments: Attachment[]): Promise<void> {
  const withAi = getSettings().aiMode === "ollama";
  hideBanner();
  addMessage(projectId, {
    role: "user",
    text: text || "Bitte sieh dir die Anhänge an.",
    atts: attachments.map((a) => ({
      name: a.name,
      type: a.type,
      thumb: a.type === "image" ? a.thumb : "",
    })),
  });
  const label = withAi ? "KI arbeitet" : "Vorlagen werden eingebaut";
  await startRun({ kind: "chat", label, projectId }, async (run) => {
    if (withAi) await runAiEdit(run, text, attachments);
    else await runTemplateEdit(run, text, attachments);
  });
}

/** Schnellauswahl im leeren Chat. Schon Getipptes bleibt stehen. */
export async function requestFeature(id: FeatureId): Promise<void> {
  const projectId = useProjects.getState().currentId;
  const text = `Baue ein: ${FEATURES[id].label}`;
  if (projectId && canSend(projectId, text)) await send(projectId, text, []);
}

/** Legt ein Log als Anhang ins Eingabefeld, ohne zu senden. */
export function attachLog(projectId: string, log: string) {
  addTextAttachment(projectId, "server.log", log.slice(-12_000));
  appendDraftText(projectId, "Finde die Ursache für den Fehler im Log und behebe ihn.");
}

/** Schickt den Fehler vom Testserver an die KI. Öffnet dafür das getestete Projekt. */
export async function fixServerError(): Promise<void> {
  const { projectId } = useServer.getState();
  if (isRunning()) {
    toast.info(BUSY_MESSAGE);
    return;
  }
  if (!projectId || !getProject(projectId)) {
    toast.info("Das getestete Projekt gibt es nicht mehr");
    return;
  }
  openProject(projectId);
  const text =
    "Beim Test auf dem Server gab es einen Fehler. Finde im Log die Ursache und behebe sie.";
  const log: Attachment = {
    id: uid(),
    name: "testserver.log",
    type: "text",
    content: serverProblem(),
  };
  if (canSend(projectId, text)) return send(projectId, text, [log]);
  // Später nach dem Einrichten der KI kann der Nutzer selbst senden
  appendDraftText(projectId, text);
  addTextAttachment(projectId, log.name, log.content);
}
