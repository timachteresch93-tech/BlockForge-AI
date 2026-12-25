import { toast } from "sonner";
import { parseBackup } from "@/domain/db";
import { modelName } from "@/domain/models";
import { toHostError } from "@/lib/host";
import { canChangeAi, deleteModel, removeEngine } from "../ai";
import { confirm, confirmDelete } from "../dialogs";
import { backupFile, flush, restoreBackup, wipeData } from "../persistence";
import { clearChats } from "../projects";
import { BUSY_MESSAGE, isRunning, stopRun } from "../run";
import { saveFile } from "../save-file";
import { stopServer } from "../server";
import { resetSettings } from "../settings";

function isIdle(): boolean {
  if (isRunning()) toast.info(BUSY_MESSAGE);
  return !isRunning();
}

export async function exportBackup(): Promise<void> {
  const { name, json } = backupFile();
  if (await saveFile(name, json)) toast.success("Sicherung erstellt");
}

export async function askRestoreBackup(file: File): Promise<void> {
  if (!isIdle()) return;
  try {
    const db = parseBackup(await file.text());
    const accepted = await confirm({
      title: "Sicherung einspielen?",
      body: `Aktuelle Daten werden ersetzt. Projekte in der Datei: ${db.projects.length}.`,
      confirmLabel: "Einspielen",
      danger: true,
    });
    if (!accepted || !isIdle()) return;
    if (await restoreBackup(db)) toast.success("Sicherung eingespielt");
  } catch (error) {
    toast.error(`Import fehlgeschlagen: ${toHostError(error).message}`);
  }
}

export async function askClearChats(): Promise<void> {
  if (!isIdle()) return;
  const accepted = await confirm({
    title: "Alle Chats löschen?",
    body: "Das kann nicht rückgängig gemacht werden.",
    confirmLabel: "Löschen",
    danger: true,
  });
  if (!accepted || !isIdle()) return;
  clearChats();
  if (await flush()) toast.success("Chats gelöscht");
}

export async function askResetSettings(): Promise<void> {
  const body = "Projekte bleiben erhalten.";
  if (
    !(await confirm({ title: "Einstellungen zurücksetzen?", body, confirmLabel: "Zurücksetzen" }))
  )
    return;
  resetSettings();
  toast.success("Zurückgesetzt");
}

/** true, wenn alles gelöscht wurde. Danach zur Startseite wechseln. */
export async function askWipeData(): Promise<boolean> {
  const accepted = await confirm({
    title: "Wirklich alles löschen?",
    body: "Alle Projekte, Chats, Einstellungen und Testserver werden endgültig entfernt. Die geladene KI bleibt. Exportiere vorher eine Sicherung, wenn du etwas behalten willst.",
    confirmLabel: "Alles löschen",
    danger: true,
  });
  if (!accepted) return false;
  await stopRun();
  await stopServer();
  try {
    await wipeData();
    toast.success("Alles gelöscht");
    return true;
  } catch (error) {
    toast.error(`Löschen fehlgeschlagen: ${toHostError(error).message}`);
    return false;
  }
}

export async function askDeleteModel(id: string): Promise<void> {
  if (!canChangeAi()) return;
  const body = "Das Modell wird vom PC entfernt. Du kannst es später neu herunterladen.";
  if ((await confirmDelete(`${modelName(id)} löschen?`, body)) && canChangeAi())
    await deleteModel(id);
}

export async function askRemoveAi(): Promise<void> {
  if (!canChangeAi()) return;
  const accepted = await confirm({
    title: "KI vom PC entfernen?",
    body: "Das KI-Programm und alle geladenen Modelle werden gelöscht. Deine Projekte bleiben erhalten.",
    confirmLabel: "Entfernen",
    danger: true,
  });
  if (accepted && canChangeAi()) await removeEngine();
}
