import {
  answerText,
  buildMessages,
  isLooping,
  parseFiles,
  REVIEW_PROMPT,
  streamState,
} from "@/domain/ai-protocol";
import { checkProject, isError } from "@/domain/check";
import { modelName } from "@/domain/models";
import { type Attachment, changedFiles, type Files, findPath, sameFiles } from "@/domain/project";
import { streamChat } from "../ai";
import { showBanner } from "../banner";
import {
  addMessage,
  addSnapshot,
  getProject,
  selectFile,
  useProjects,
  writeFiles,
} from "../projects";
import type { Run } from "../run";
import { getSettings } from "../settings";

const STREAM_INTERVAL = 150;
/** Von einer langen Antwort ist beim Schreiben nur das Ende zu sehen, sonst stockt die Oberfläche. */
const LIVE_LENGTH = 4000;
let slowHintShown = false;

/** Weist einmal darauf hin, wenn die KI dauerhaft unter 7 Tokens pro Sekunde schreibt. */
function createSpeedCheck() {
  let startedAt = 0;
  let count = 0;
  return () => {
    startedAt ||= Date.now();
    count++;
    const seconds = (Date.now() - startedAt) / 1000;
    if (slowHintShown || seconds < 20 || count / seconds >= 7) return;
    slowHintShown = true;
    showBanner({
      type: "warn",
      text: "Die KI ist gerade langsam. Schließe Spiele und andere Programme, die deine Grafikkarte nutzen, oder nimm eine kleinere KI.",
      action: { id: "setup", label: "Andere KI wählen" },
    });
  };
}

/** Übernimmt neue Inhalte und behält die Schreibweise vorhandener Pfade bei. */
function mergeFiles(files: Files, changes: Files): Files {
  const merged = { ...files };
  for (const [path, content] of Object.entries(changes))
    merged[findPath(merged, path) ?? path] = content;
  return merged;
}

export const projectErrors = (run: Run) =>
  checkProject(run.project(), getSettings()).filter(isError);

/** Zeigt die passende Datei, aber nur wenn das Projekt noch geöffnet ist. */
export function showChangedFile(projectId: string, before: Files, after: Files) {
  if (useProjects.getState().currentId !== projectId) return;
  const changed = changedFiles(before, after);
  const best =
    changed.find((path) => path.endsWith(".java") && before[path] === undefined) ??
    changed.find((path) => path.endsWith(".java")) ??
    changed[0];
  if (best) selectFile(best);
}

/**
 * Lässt die KI eine Aufgabe umsetzen, ihren Code prüfen und Strukturfehler beheben.
 * Die letzte Chat-Nachricht muss die Aufgabe selbst sein. Liefert true, wenn sich Dateien ändern.
 */
export async function runAiEdit(
  run: Run,
  task: string,
  attachments: Attachment[],
): Promise<boolean> {
  const { selfReview, maxFix, autoSnap, profile, instructions, model } = getSettings();
  const src = `KI-generiert • ${modelName(model)}`;
  const start = run.project();
  const history = start.chat.slice(0, -1);
  const { currentId, activeFile } = useProjects.getState();
  const opened = currentId === run.projectId && activeFile ? [activeFile] : [];
  const touched = new Set<string>();
  let lastAnswer = "";

  run.resetSteps({ plan: "active" });
  if (autoSnap) addSnapshot(run.projectId, "Vor KI-Änderung");

  const ask = async (label: string, instruction?: string) => {
    const messages = buildMessages({
      project: run.project(),
      task,
      history,
      attachments,
      priority: [...touched, ...opened],
      profile,
      instructions,
      followUp: instruction ? { answer: lastAnswer, instruction } : undefined,
    });
    run.view({ live: { text: label, src } });
    const checkSpeed = createSpeedCheck();
    const stuck = new AbortController();
    let partial = "";
    let nextUpdate = 0;
    const onText = (answer: string) => {
      partial = answer;
      checkSpeed();
      if (isLooping(answer)) stuck.abort();
      const startedAt = Date.now();
      if (startedAt < nextUpdate) return;
      const { text, writing } = streamState(answer);
      const progress = writing ? `\n\nSchreibe \`${writing.path}\`, Zeile ${writing.line}` : "";
      run.view({ live: { text: (text.slice(-LIVE_LENGTH) || label) + progress, src } });
      // Sehr lange Antworten seltener auswerten, damit die Oberfläche bedienbar bleibt
      nextUpdate = Date.now() + Math.max(STREAM_INTERVAL, 10 * (Date.now() - startedAt));
    };

    let answer: string;
    try {
      answer = await streamChat({
        messages,
        signal: AbortSignal.any([run.signal, stuck.signal]),
        onText,
      });
    } catch (error) {
      if (stuck.signal.aborted && !run.signal.aborted) {
        // Der Text selbst bleibt weg: Im Verlauf würde er die KI gleich wieder hängen lassen
        addMessage(run.projectId, {
          role: "ai",
          text: "Die KI hat sich ständig wiederholt und wurde angehalten. Diese Antwort wurde nicht übernommen.",
          src,
        });
        return false;
      }
      const text = parseFiles(partial).text || "Abgebrochen, bevor eine Antwort fertig war.";
      addMessage(run.projectId, { role: "ai", text, src });
      throw error;
    } finally {
      run.view({ live: null });
    }
    const parsed = parseFiles(answer);
    const { files } = run.project();
    const merged = mergeFiles(files, parsed.files);
    const changed = changedFiles(files, merged);
    if (changed.length) writeFiles(run.projectId, merged);
    for (const path of changed) touched.add(path);
    lastAnswer = parsed.text;
    addMessage(run.projectId, { role: "ai", text: answerText(parsed), src, changed });
    return Object.keys(parsed.files).length > 0;
  };

  run.steps({ plan: "done", code: "active" });
  if (!(await ask("Denke nach …"))) {
    run.steps({ code: "skip", review: "skip" });
    return false;
  }
  const saveResult = () => addSnapshot(run.projectId, `KI: ${(task || "Anhänge").slice(0, 60)}`);
  let errors: ReturnType<typeof projectErrors>;
  try {
    run.steps({ code: "done", review: "active" });
    if (selfReview) await ask("Prüfe den Code …", REVIEW_PROMPT);

    errors = projectErrors(run);
    for (let attempt = 1; errors.length && attempt <= maxFix; attempt++) {
      run.steps({ review: "error", fix: "active" });
      const list = errors.map((e) => `- ${e.file}: ${e.msg}`).join("\n");
      await ask(
        `Behebe Fehler, Versuch ${attempt} …`,
        `Die automatische Prüfung meldet diese Fehler. Behebe sie:\n${list}`,
      );
      errors = projectErrors(run);
    }
  } finally {
    // Auch nach „Stoppen“ sollen die schon übernommenen Dateien im Verlauf stehen
    if (getProject(run.projectId)) saveResult();
  }

  const { files } = run.project();
  showChangedFile(run.projectId, start.files, files);
  run.steps({
    review: errors.length ? "error" : "done",
    fix: errors.length ? "error" : "skip",
  });
  if (errors.length)
    addMessage(run.projectId, {
      role: "ai",
      text: `Diese Fehler sind noch offen:\n- ${errors.map((e) => e.msg).join("\n- ")}`,
    });
  return !sameFiles(start.files, files);
}
