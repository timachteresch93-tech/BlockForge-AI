import { toast } from "sonner";
import { FEATURES, type FeatureId } from "@/domain/templates";
import { isAiReady, useAi } from "../ai";
import { hideBanner, showBanner } from "../banner";
import { addTextAttachment, clearDraft, getDraft, setDraftText } from "../composer";
import { addMessage, getProject, openProject, useProjects } from "../projects";
import { BUSY_MESSAGE, isRunning, startRun } from "../run";
import { serverProblem, useServer } from "../server";
import { getSettings } from "../settings";
import { runAiEdit } from "./ai-edit";
import { runTemplateEdit } from "./template-edit";

/** Ohne bereite KI bleibt der Text stehen und der Nutzer erfährt, was zu tun ist. */
function aiAvailable(projectId: string): boolean {
  if (isAiReady()) return true;
  const { setup, engine } = useAi.getState();
  if (setup || engine.state === "work")
    toast.info(
      "Die KI wird gerade vorbereitet. Dein Text bleibt stehen, sende ihn gleich noch einmal.",
    );
  else
    showBanner({
      type: "warn",
      text: "Dafür brauchst du die KI. Sie ist mit einem Klick eingerichtet, dein Text bleibt stehen.",
      action: { id: "setup", label: "KI einrichten" },
      projectId,
    });
  return false;
}

/** Sendet Text und Anhänge aus dem Eingabefeld des geöffneten Projekts. */
export async function sendMessage(): Promise<void> {
  const projectId = useProjects.getState().currentId;
  if (!projectId) return;
  const { text: raw, attachments } = getDraft(projectId);
  const text = raw.trim();
  if (!text && !attachments.length) return;
  if (isRunning()) {
    toast.info(BUSY_MESSAGE);
    return;
  }
  const withAi = getSettings().aiMode === "ollama";
  if (withAi && !aiAvailable(projectId)) return;

  hideBanner();
  clearDraft(projectId);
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

/** Schnellauswahl im leeren Chat. */
export function requestFeature(id: FeatureId): Promise<void> {
  const projectId = useProjects.getState().currentId;
  if (projectId) setDraftText(projectId, `Baue ein: ${FEATURES[id].label}`);
  return sendMessage();
}

/** Legt ein Log als Anhang ins Eingabefeld, ohne zu senden. */
export function attachLog(projectId: string, log: string) {
  addTextAttachment(projectId, "server.log", log.slice(-12_000));
  setDraftText(projectId, "Finde die Ursache für den Fehler im Log und behebe ihn.");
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
  clearDraft(projectId);
  addTextAttachment(projectId, "testserver.log", serverProblem());
  setDraftText(
    projectId,
    "Beim Test auf dem Server gab es einen Fehler. Finde im Log die Ursache und behebe sie.",
  );
  await sendMessage();
}
