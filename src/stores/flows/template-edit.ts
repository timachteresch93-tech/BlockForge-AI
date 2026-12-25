import { autoFix, checkProject, isError } from "@/domain/check";
import { findWishes } from "@/domain/home-intent";
import { analyzeLog } from "@/domain/log-analysis";
import { type Attachment, changedFiles } from "@/domain/project";
import { SOFTWARE } from "@/domain/software";
import { addFeature, FEATURE_IDS, FEATURES } from "@/domain/templates";
import { addMessage, addSnapshot, writeFiles } from "../projects";
import type { Run } from "../run";
import { getSettings } from "../settings";
import { projectErrors } from "./ai-edit";
import { showChangedFile } from "./show-changed-file";

const SRC = "Feste Vorlage, keine KI";
const bullets = (title: string, lines: string[]) =>
  lines.length ? `${title}\n- ${lines.join("\n- ")}` : "";

function repair(run: Run, attachments: Attachment[]) {
  const project = run.project();
  const settings = getSettings();
  run.resetSteps({ plan: "done", code: "skip", review: "active", fix: "active" });
  if (settings.autoSnap) addSnapshot(run.projectId, "Vor Korrektur");
  const { files, fixed } = autoFix(project, settings);
  if (fixed.length) {
    writeFiles(run.projectId, files);
    addSnapshot(run.projectId, "Fehler behoben");
  }
  const open = checkProject({ ...project, files }, settings);
  run.steps({ review: "done", fix: open.some(isError) ? "error" : "done", done: "done" });
  const findings = attachments.flatMap((a) =>
    a.type === "text" ? analyzeLog(a.content, files).items : [],
  );
  const text = [
    bullets("Behoben:", fixed) ||
      "Die Strukturprüfung hat nichts gefunden, das ich automatisch beheben kann.",
    bullets(
      "Noch offen:",
      open.map((issue) => issue.msg),
    ),
    bullets(
      "Aus deinem Log:",
      findings.map((f) => `${f.title}: ${f.help}`),
    ),
  ]
    .filter(Boolean)
    .join("\n\n");
  addMessage(run.projectId, {
    role: "ai",
    text,
    src: SRC,
    changed: changedFiles(project.files, files),
  });
}

function explain(run: Run, text: string) {
  run.resetSteps({ plan: "done", code: "skip", review: "skip" });
  addMessage(run.projectId, { role: "ai", text, src: SRC });
}

/** Arbeitet ohne KI: behebt Strukturfehler oder baut bekannte Bausteine ein. */
export async function runTemplateEdit(
  run: Run,
  text: string,
  attachments: Attachment[],
): Promise<void> {
  const project = run.project();
  if (/prüf|fehler|\bfix|behebe|repar|kaputt/i.test(text)) return repair(run, attachments);
  if (SOFTWARE[project.sw].family !== "bukkit")
    return explain(
      run,
      `Für ${project.sw} liegt ein startfähiges Grundgerüst im Projekt. Fertige Funktions-Vorlagen gibt es ohne KI nur für Bukkit-Plugins wie Paper oder Spigot. Richte links unter „KI“ eine KI ein, dann schreibt sie auch hier eigene Funktionen.`,
    );
  const { features, commands } = findWishes(text);
  if (!features.length && !commands.length) {
    const known = FEATURE_IDS.map((id) => FEATURES[id].label).join(", ");
    const hint = attachments.length ? "\n\nBilder und Dateien kann nur eine KI auswerten." : "";
    return explain(
      run,
      `Dafür habe ich keine Vorlage. Ohne KI kann ich einbauen: ${known}. Außerdem lege ich ein Grundgerüst an, wenn du einen Befehl wie \`/meinbefehl\` nennst.\n\nFür freie Wünsche richtest du links unter „KI“ eine KI ein.${hint}`,
    );
  }

  run.resetSteps({ plan: "done", code: "active" });
  if (getSettings().autoSnap) addSnapshot(run.projectId, "Vor Änderung");
  let files = project.files;
  const notes: string[] = [];
  const wishes = [
    ...features.map((feature) => ({ feature })),
    ...commands.map((command) => ({ command })),
  ];
  for (const wish of wishes) {
    const result = addFeature({ ...project, files }, wish);
    files = result.files;
    notes.push(...result.notes);
  }
  const changed = changedFiles(project.files, files);
  if (changed.length) writeFiles(run.projectId, files);
  const labels = features.map((id) => FEATURES[id].label);
  addSnapshot(run.projectId, [...labels, ...commands.map((c) => `/${c}`)].join(", ").slice(0, 80));
  showChangedFile(run.projectId, project.files, files);

  const errors = projectErrors(run);
  run.steps({ code: "done", review: errors.length ? "error" : "done" });
  const built = [...labels, ...commands.map((c) => `Grundgerüst für \`/${c}\``)].join(", ");
  const verdict = errors.length
    ? `Die Prüfung meldet noch: ${errors.map((e) => e.msg).join(" ")}`
    : changed.length && "Die Strukturprüfung ist bestanden. Du kannst jetzt bauen.";
  addMessage(run.projectId, {
    role: "ai",
    text: [
      changed.length ? `Eingebaut: ${built}.` : "Es war nichts zu ändern.",
      [...new Set(notes)].join("\n"),
      verdict,
    ]
      .filter(Boolean)
      .join("\n\n"),
    src: SRC,
    changed,
  });
}
