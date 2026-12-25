import { toast } from "sonner";
import { autoFix } from "@/domain/check";
import { parseIdea } from "@/domain/home-intent";
import {
  type Attachment,
  baseName,
  cleanPath,
  findPath,
  MAX_FILE_BYTES,
  MAX_PROJECT_NAME,
} from "@/domain/project";
import { pickVersion, SOFTWARE } from "@/domain/software";
import { addFeature, classOf, FEATURES, type FeatureId } from "@/domain/templates";
import { detectPlatform, MAX_ZIP_BYTES, makeZip, readZip } from "@/domain/zip";
import { host, inApp, toHostError } from "@/lib/host";
import { removeAttachment, setDraftText } from "../composer";
import { confirm, confirmDelete, prompt } from "../dialogs";
import { flush, saveNow } from "../persistence";
import {
  addMessage,
  addSnapshot,
  createProject,
  deleteFile,
  deleteSnapshot,
  getProject,
  removeProject,
  renameFile,
  restoreSnapshot,
  setFile,
  setProjectName,
  useProjects,
  writeFiles,
} from "../projects";
import { BUSY_MESSAGE, isProjectBusy, isRunning, stopRun } from "../run";
import { saveFile } from "../save-file";
import { stopServer, useServer } from "../server";
import { getSettings } from "../settings";
import { sendMessage } from "./chat";

/** Während KI oder Build am Projekt arbeiten, darf niemand sonst die Dateien ändern. */
function canEdit(projectId: string): boolean {
  const busy = isProjectBusy(projectId);
  if (busy) toast.info(BUSY_MESSAGE);
  return !busy;
}

const report = (error: string | null) => {
  if (error) toast.error(error);
  return !error;
};

// ---------------------------------------------------------------- Neue Projekte

/** Startet aus einer frei formulierten Idee und sendet sie direkt. Danach Arbeitsbereich öffnen. */
export function startFromIdea(text: string): boolean {
  const idea = text.trim();
  if (!idea) return false;
  if (isRunning()) {
    toast.info(BUSY_MESSAGE);
    return false;
  }
  const { notice, ...intent } = parseIdea(idea, getSettings());
  if (notice) toast.info(notice);
  const project = createProject(intent);
  setDraftText(project.id, idea);
  void sendMessage();
  return true;
}

/** Neues Projekt mit fertig eingebautem Baustein. */
export function startTemplate(id: FeatureId) {
  const { defSw, defVer } = getSettings();
  const sw = SOFTWARE[defSw].family === "bukkit" ? defSw : "Paper";
  const { label } = FEATURES[id];
  const project = createProject({ name: label, sw, ver: pickVersion(sw, defVer) });
  const { files, changed } = addFeature(project, { feature: id });
  writeFiles(project.id, files);
  addSnapshot(project.id, label);
  addMessage(project.id, {
    role: "ai",
    text: `Vorlage „${label}“ eingebaut. Beschreibe jetzt, was du ändern möchtest.`,
    src: "Feste Vorlage",
    changed,
  });
}

/** Öffnet ein ZIP als neues Projekt. true, wenn es geklappt hat. */
export async function importProject(file: File): Promise<boolean> {
  try {
    if (file.size > MAX_ZIP_BYTES) throw new Error("Datei ist größer als 8 MB");
    const { files, skipped } = readZip(new Uint8Array(await file.arrayBuffer()));
    const count = Object.keys(files).length;
    if (!count) throw new Error("Keine passenden Dateien gefunden");
    const { sw, ver } = detectPlatform(files);
    createProject({ name: file.name.replace(/(-quellcode)?\.zip$/i, ""), sw, ver, files });
    toast.success(`Als ${sw}-Projekt importiert, Dateien: ${count}`);
    if (skipped.length) {
      const more = skipped.length > 3 ? ` und ${skipped.length - 3} weitere` : "";
      toast.info(`Übersprungen: ${skipped.slice(0, 3).map(baseName).join(", ")}${more}`);
    }
    return true;
  } catch (error) {
    toast.error(`Import fehlgeschlagen: ${toHostError(error).message}`);
    return false;
  }
}

export async function exportProject(id: string): Promise<void> {
  const project = getProject(id);
  if (!project) return;
  if (await saveFile(`${classOf(project.name)}-quellcode.zip`, makeZip(project.files)))
    toast.success("Quellcode als ZIP exportiert");
}

export async function askRenameProject(id: string): Promise<void> {
  const project = getProject(id);
  if (!project) return;
  await prompt({
    title: "Projekt umbenennen",
    value: project.name,
    hint: "Ändert nur den Anzeigenamen, nicht den Code.",
    submit: (name) => {
      if (!name.trim()) return "Bitte gib einen Namen ein";
      if (name.trim().length > MAX_PROJECT_NAME) return `Höchstens ${MAX_PROJECT_NAME} Zeichen`;
      setProjectName(id, name);
      return null;
    },
  });
}

/** Löscht nach Rückfrage Projekt und Testserver. Ein laufender Vorgang wird vorher gestoppt. */
export async function askDeleteProject(id: string): Promise<boolean> {
  const project = getProject(id);
  if (!project) return false;
  const body = `„${project.name}“ wird mit Chat und Verlauf endgültig gelöscht.`;
  if (!(await confirmDelete("Projekt löschen?", body))) return false;
  if (isProjectBusy(id)) await stopRun();
  if (useServer.getState().projectId === id) await stopServer();
  removeProject(id);
  if (inApp)
    await host.deleteProjectData(id).catch((error) => {
      toast.error(`Dateien des Projekts nicht gelöscht: ${toHostError(error).message}`);
    });
  await flush();
  toast.success("Projekt gelöscht");
  return true;
}

// ---------------------------------------------------------------------- Dateien

/** `folder` füllt den Pfad vor, zum Beispiel aus dem Dateibaum. */
export async function askNewFile(projectId: string, folder = ""): Promise<void> {
  if (!canEdit(projectId)) return;
  await prompt({
    title: "Neue Datei",
    value: folder && `${folder}/`,
    hint: "Zum Beispiel src/main/resources/messages.yml",
    submit: (value) => (canEdit(projectId) ? setFile(projectId, value, "") : null),
  });
}

/** Liefert den neuen Pfad, null = abgebrochen. */
export async function askRenameFile(projectId: string, path: string): Promise<string | null> {
  if (!canEdit(projectId)) return null;
  const input = await prompt({
    title: "Datei umbenennen",
    value: path,
    submit: (value) => (canEdit(projectId) ? renameFile(projectId, path, value) : null),
  });
  return input && cleanPath(input);
}

export async function askDeleteFile(projectId: string, path: string): Promise<boolean> {
  if (!canEdit(projectId)) return false;
  if (!(await confirmDelete("Datei löschen?", path)) || !canEdit(projectId)) return false;
  deleteFile(projectId, path);
  return true;
}

/** Übernimmt einen Anhang als Projektdatei. */
export async function askSaveAttachment(projectId: string, attachment: Attachment): Promise<void> {
  const project = getProject(projectId);
  if (!project || !canEdit(projectId)) return;
  const image = attachment.type === "image";
  const content = image ? attachment.original : attachment.content;
  // base64 ist um ein Drittel länger als die Datei selbst
  if (content.length * (image ? 0.75 : 1) > MAX_FILE_BYTES) {
    toast.info("Projektdateien dürfen höchstens 1 MB groß sein");
    return;
  }
  const resource = image && SOFTWARE[project.sw].family !== "datapack";
  const input = await prompt({
    title: "Speichern unter",
    value: resource ? `src/main/resources/${baseName(attachment.name)}` : attachment.name,
  });
  if (input === null) return;
  const path = cleanPath(input);
  const existing = path && findPath(getProject(projectId)?.files ?? {}, path);
  if (existing) {
    const body = `${existing} gibt es schon.`;
    if (!(await confirm({ title: "Datei ersetzen?", body, confirmLabel: "Ersetzen" }))) return;
  }
  if (!canEdit(projectId) || !report(setFile(projectId, input, content, true))) return;
  removeAttachment(projectId, attachment.id);
  toast.success("Datei übernommen");
}

/** Behebt Strukturfehler auf der Seite „Fehlerbehebung“. */
export function fixProject(projectId: string) {
  const project = getProject(projectId);
  if (!project || !canEdit(projectId)) return;
  const { files, fixed } = autoFix(project, getSettings());
  if (!fixed.length) {
    toast.info("Nichts automatisch behebbar");
    return;
  }
  addSnapshot(projectId, "Vor automatischer Korrektur");
  writeFiles(projectId, files);
  addSnapshot(projectId, "Automatische Korrektur");
  toast.success(`${fixed.length} Fehler behoben`);
}

// ----------------------------------------------------------------------- Verlauf

/** Strg+S: Stand anlegen und alles speichern. */
export async function saveSnapshot(): Promise<void> {
  const { currentId } = useProjects.getState();
  if (!currentId) return;
  const result = addSnapshot(currentId, "Manuell gespeichert");
  if (!(await saveNow()) || !result) return;
  if (result.created) toast.success(`Stand #${result.snapshot.n} gespeichert`);
  else toast.info("Keine Änderungen seit dem letzten Stand");
}

export async function askRestoreSnapshot(projectId: string, snapshotId: string): Promise<void> {
  const wanted = getProject(projectId)?.history.find((h) => h.id === snapshotId);
  if (!wanted || !canEdit(projectId)) return;
  const accepted = await confirm({
    title: `Stand #${wanted.n} wiederherstellen?`,
    body: "Der jetzige Stand wird vorher automatisch gesichert.",
    confirmLabel: "Wiederherstellen",
  });
  if (accepted && canEdit(projectId) && restoreSnapshot(projectId, snapshotId))
    toast.success(`Stand #${wanted.n} wiederhergestellt`);
}

export async function askDeleteSnapshot(projectId: string, snapshotId: string): Promise<void> {
  const body = "Dieser gespeicherte Stand wird endgültig entfernt.";
  if (await confirmDelete("Stand löschen?", body)) deleteSnapshot(projectId, snapshotId);
}
