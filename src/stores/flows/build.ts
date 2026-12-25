import { autoFix, checkProject, describeIssue, type Issue, isError } from "@/domain/check";
import { formatSize } from "@/domain/format";
import { isCompileError } from "@/domain/log-analysis";
import type { Project } from "@/domain/project";
import { type Output, SOFTWARE } from "@/domain/software";
import { buildScripts, classOf, createFiles } from "@/domain/templates";
import { makeZip } from "@/domain/zip";
import { type BuildResult, host, inApp, toHostError } from "@/lib/host";
import { abortError, cancellable, isAbort, sleep } from "../abort";
import { isAiReady, refreshHostInfo, useAi } from "../ai";
import { hideBanner, showBanner } from "../banner";
import { setDebugLog } from "../debug";
import { confirm } from "../dialogs";
import { addMessage, addSnapshot, trustScripts, useProjects, writeFiles } from "../projects";
import { type Run, startRun, useRun } from "../run";
import { saveFile } from "../save-file";
import { getSettings } from "../settings";
import { runAiEdit } from "./ai-edit";

const DIRECTLY_USABLE: Output[] = ["ZIP", "LUA"];
/** Kann die Windows-App dieses Projekt selbst kompilieren? */
export const canCompile = ({ sw }: Pick<Project, "sw">) =>
  inApp && ["JAR", "SERVER"].includes(SOFTWARE[sw].output) && SOFTWARE[sw].family !== "nukkit";

/** Prüft und baut das geöffnete Projekt. */
export async function buildCurrentProject(): Promise<void> {
  const projectId = useProjects.getState().currentId;
  if (!projectId) return;
  await startRun({ kind: "build", label: "Projekt wird gebaut", projectId }, async (run) => {
    await buildProject(run);
  });
}

/** Kompletter Bauvorgang: Prüfung, automatische Korrektur, Kompilieren. false = nicht baubar. */
export async function buildProject(run: Run): Promise<boolean> {
  hideBanner();
  run.view({ artifact: null, consoleState: "checking" });
  run.steps({ build: "active", fix: "wait", done: "wait" });
  const { name, sw, ver } = run.project();
  run.log(`Prüfe ${name} für ${sw} ${ver}`, "info");
  if (!checkStructure(run)) return false;
  return canCompile(run.project()) ? compile(run) : packSources(run);
}

function checkStructure(run: Run): boolean {
  const settings = getSettings();
  const kindOf = (issue: Issue) => (isError(issue) ? "err" : "warn");
  let issues = checkProject(run.project(), settings);
  if (issues.some(isError) && settings.autoFix) {
    run.steps({ fix: "active" });
    for (const issue of issues) run.log(describeIssue(issue), kindOf(issue));
    const { files, fixed } = autoFix(run.project(), settings);
    if (fixed.length) {
      if (settings.autoSnap) addSnapshot(run.projectId, "Vor automatischer Korrektur");
      writeFiles(run.projectId, files);
      addSnapshot(run.projectId, "Automatische Korrektur");
    }
    for (const message of fixed) run.log(`Automatisch behoben: ${message}`, "ok");
    issues = checkProject(run.project(), settings);
    run.steps({ fix: issues.some(isError) ? "error" : "done" });
  }
  for (const issue of issues)
    run.log(`${isError(issue) ? "FEHLER" : "HINWEIS"} ${describeIssue(issue)}`, kindOf(issue));

  const errors = issues.filter(isError);
  if (!errors.length) {
    if (useRun.getState().view.steps.fix === "wait") run.steps({ fix: "skip" });
    return true;
  }
  run.steps({ build: "error" });
  run.view({ consoleState: "error" });
  setDebugLog(errors.map((e) => `${e.file}: ${e.msg}`).join("\n"));
  showBanner({
    type: "error",
    text: `Prüfung fehlgeschlagen: ${errors.length} Fehler gefunden.`,
    action: { id: "debug", label: "Fehler beheben" },
    projectId: run.projectId,
  });
  return false;
}

/** Ohne Compiler: fertiges Datapack oder Quellpaket als ZIP. */
function packSources(run: Run): boolean {
  const { name, sw, files } = run.project();
  const { output, family } = SOFTWARE[sw];
  const usable = DIRECTLY_USABLE.includes(output);
  const data = makeZip(files);
  const fileName = `${classOf(name)}${usable ? "" : "-quellcode"}.zip`;
  run.view({
    artifact: { native: false, name: fileName, size: data.length, data, usable },
    consoleState: "idle",
  });
  run.steps({ build: "done", done: "done" });
  run.log(
    `Strukturprüfung bestanden: ${Object.keys(files).length} Dateien, ${formatSize(data.length)}`,
    "ok",
  );
  if (usable) run.log(`${fileName} ist fertig und kann direkt verwendet werden.`, "ok");
  else if (!inApp)
    run.log(
      `Der Browser kann keine ${output} kompilieren. Nutze dafür die Windows-App oder das Quellpaket.`,
      "warn",
    );
  else
    run.log(
      family === "nukkit"
        ? "Für Nukkit musst du zuerst die Server-JAR in den Ordner „libs“ des Quellpakets legen und dort selbst „gradle build“ ausführen."
        : "PHAR-Dateien kann die App noch nicht bauen. Nutze das Quellpaket mit PocketMine DevTools.",
      "warn",
    );
  showBanner({
    type: usable ? "ok" : "warn",
    text: usable
      ? `${fileName} ist fertig.`
      : `Prüfung bestanden. Fertig ist das Quellpaket, noch keine ${output}.`,
    action: { id: "artifact", label: "Speichern" },
    projectId: run.projectId,
  });
  return true;
}

/** Holt die nötigen Zustimmungen. Ohne sie endet der Vorgang als „Gestoppt“. */
async function askPermissions(run: Run) {
  const tools =
    useAi.getState().info?.toolsReady ||
    (await confirm(
      {
        title: "Bauwerkzeuge laden?",
        body: "Zum Bauen lädt BlockForge einmalig Java 25 (Adoptium) und Gradle, zusammen rund 270 MB. Das geht automatisch. Danach lädt Gradle die Bibliotheken deiner Projekte. Mods brauchen zusätzlich Minecraft-Dateien und mehr Platz.",
        confirmLabel: "Laden und bauen",
      },
      run.signal,
    ));
  if (!tools) throw abortError();

  // Build-Skripte sind Programme. Veränderte oder fremde Skripte nur nach Zustimmung ausführen.
  const { name, sw, ver, files, trusted } = run.project();
  const scripts = buildScripts(files);
  if (scripts === trusted || scripts === buildScripts(createFiles(name, sw, ver, getSettings())))
    return;
  const allowed = await confirm(
    {
      title: "Build-Skript ausführen?",
      body: "Die Build-Dateien stammen nicht unverändert aus einer BlockForge-Vorlage. Sie können beliebige Programme auf deinem PC starten. Fahre nur fort, wenn du ihnen vertraust.",
      confirmLabel: "Vertrauen und bauen",
      danger: true,
    },
    run.signal,
  );
  if (!allowed) throw abortError();
  trustScripts(run.projectId, scripts);
}

type Attempt = { ok: true; result: BuildResult } | { ok: false; error: string; log: string };

async function buildOnce(run: Run): Promise<Attempt> {
  if (!Object.keys(run.project().files).some((n) => /^build\.gradle(\.kts)?$/.test(n))) {
    const error =
      "Zum Bauen braucht das Projekt eine build.gradle. Reine Maven-Projekte (pom.xml) werden noch nicht unterstützt.";
    return { ok: false, error, log: error };
  }
  await askPermissions(run);
  const { id, sw, files } = run.project();
  const errors: string[] = [];
  const stopListening = host.onBuildLog(({ line, kind }) => {
    const bad = kind === "err" || /(?:error|fehler):|FAILED|^e: /i.test(line);
    // Ab dem ersten Fehler alles merken, die Folgezeilen erklären ihn
    if (bad || errors.length) errors.push(line);
    run.log(line, bad ? "err" : kind);
  });
  try {
    const dist = SOFTWARE[sw].family === "minestom";
    const result = await cancellable(
      run.signal,
      () => host.build({ id, files, dist }),
      host.cancelBuild,
    );
    return { ok: true, result };
  } catch (error) {
    if (isAbort(error)) throw error;
    // Die letzten Zeilen können kurz nach dem Ergebnis eintreffen
    await sleep(50);
    const { message } = toHostError(error);
    return { ok: false, error: message, log: errors.slice(0, 120).join("\n") || message };
  } finally {
    stopListening();
    void refreshHostInfo();
  }
}

/** Kompiliert und lässt die KI Compilerfehler beheben, höchstens so oft wie eingestellt. */
async function compile(run: Run): Promise<boolean> {
  let attempt = 0;
  while (true) {
    run.steps({ build: "active" });
    run.view({ consoleState: "building" });
    const outcome = await buildOnce(run);
    if (outcome.ok) {
      const { file, name, size } = outcome.result;
      run.log(`Fertig: ${file} (${formatSize(size)})`, "ok");
      run.steps({ build: "done", done: "done", ...(attempt ? { fix: "done" } : {}) });
      run.view({ artifact: { native: true, name, size }, consoleState: "idle" });
      showBanner({
        type: "ok",
        text: `${name} ist fertig und liegt in deinen Dokumenten unter „BlockForge AI“.`,
        action: { id: "artifact", label: "Ordner öffnen" },
        projectId: run.projectId,
      });
      return true;
    }

    run.log(outcome.error, "err");
    run.steps({ build: "error" });
    run.view({ consoleState: "error" });
    setDebugLog(outcome.log);
    const next = await fixWithAi(run, outcome.log, attempt);
    if (next !== null) {
      attempt = next;
      continue;
    }
    // Die KI-Runde hat eigene Schritte gesetzt, am Ende zählt der fehlgeschlagene Build
    run.steps({ build: "error" });
    showBanner({
      type: "error",
      text: outcome.error,
      action: { id: "debug", label: "Fehler ansehen" },
      projectId: run.projectId,
    });
    return false;
  }
}

/**
 * Lässt die KI Compilerfehler beheben. Liefert die Nummer des Versuchs, sobald sie etwas geändert
 * hat und sich ein neuer Build lohnt, sonst null.
 */
async function fixWithAi(run: Run, log: string, done: number): Promise<number | null> {
  const { aiMode, maxFix } = getSettings();
  if (aiMode !== "ollama" || !isAiReady() || !maxFix || !isCompileError(log)) return null;
  for (let attempt = done + 1; attempt <= maxFix; attempt++) {
    const unchanged =
      attempt > done + 1 ? " Deine letzte Antwort hat am Code nichts geändert." : "";
    const text = `Der Compiler meldet Fehler (Versuch ${attempt} von ${maxFix}).${unchanged} Behebe sie.`;
    addMessage(run.projectId, { role: "user", text });
    const changed = await runAiEdit(run, text, [
      { id: "compiler", name: "compiler.log", type: "text", content: log },
    ]);
    if (changed) return attempt;
  }
  run.steps({ fix: "error" });
  addMessage(run.projectId, {
    role: "ai",
    text: "Die KI konnte die Fehler nicht beheben, das Projekt lässt sich noch nicht bauen. Beschreibe das Problem genauer, nimm eine stärkere KI oder stelle im Verlauf einen früheren Stand wieder her.",
  });
  return null;
}

/** Öffnet den Ordner mit der JAR oder speichert das ZIP. */
export async function openArtifact(): Promise<void> {
  const { artifact } = useRun.getState().view;
  if (artifact?.native) await host.openOutputFolder();
  else if (artifact) await saveFile(artifact.name, artifact.data);
}
