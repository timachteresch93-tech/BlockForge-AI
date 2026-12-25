import { create } from "zustand";
import { type Db, emptyDb, normalizeDb, serializeDb } from "@/domain/db";
import { host, inApp, toHostError } from "@/lib/host";
import { commitEdits, replaceProjects, useProjects } from "./projects";
import { getSettings, useSettings } from "./settings";

type Persistence = {
  /** load-error: Daten sind unlesbar und werden nicht überschrieben, bis `startFresh` läuft */
  state: "loading" | "saved" | "pending" | "saving" | "error" | "load-error";
  message: string;
  /** Größe der gespeicherten Daten in Bytes */
  bytes: number;
};
export const usePersistence = create<Persistence>()(() => ({
  state: "loading",
  message: "",
  bytes: 0,
}));

/** Seit dem letzten Fehler wurde nichts mehr gespeichert, auch wenn gerade ein neuer Versuch läuft. */
export const hasSaveProblem = ({ state, message }: Persistence) =>
  message !== "" && state !== "load-error";

export type Storage = {
  load: () => Promise<string | null>;
  save: (json: string) => Promise<void>;
};
export const BROWSER_KEY = "blockforge.v2";
/** Nur für Entwicklung und Tests ohne Tauri */
export const browserStorage: Storage = {
  load: async () => localStorage.getItem(BROWSER_KEY),
  save: async (json) => localStorage.setItem(BROWSER_KEY, json),
};
const storage: Storage = inApp ? { load: host.loadState, save: host.saveState } : browserStorage;

/** Große Datenmengen seltener schreiben, sonst stockt das Tippen. */
const delay = () => (usePersistence.getState().bytes > 5_000_000 ? 1500 : 300);
let timer: ReturnType<typeof setTimeout> | undefined;
let dirty = false;
let writing: Promise<boolean> | null = null;
let lastJson: string | null = null;

/** Was gespeichert wird: Ohne Autosave zählt getippter Text erst nach dem Speichern. */
function currentDb(): Db {
  const { projects, currentId, unsaved } = useProjects.getState();
  return {
    settings: getSettings(),
    projects: projects.map((p) => {
      const files = unsaved[p.id];
      return files ? { ...p, files } : p;
    }),
    current: currentId,
  };
}

function apply(db: Db) {
  useSettings.setState(db.settings, true);
  replaceProjects(db.projects, db.current);
}

const byteLength = (text: string) => new TextEncoder().encode(text).length;
const canWrite = () => !["loading", "load-error"].includes(usePersistence.getState().state);

/** Schreibt, bis nichts mehr offen ist. Es läuft immer nur ein Schreibvorgang. */
async function writeAll(): Promise<boolean> {
  // Erst nach der Zuweisung in `flush` loslegen, damit `writing` am Ende sicher zurückgesetzt ist
  await null;
  const saved = await writeUntilClean();
  writing = null;
  return saved;
}

async function writeUntilClean(): Promise<boolean> {
  while (dirty) {
    dirty = false;
    const json = serializeDb(currentDb());
    if (json === lastJson) continue;
    usePersistence.setState({ state: "saving" });
    try {
      await storage.save(json);
      lastJson = json;
      usePersistence.setState({ bytes: byteLength(json) });
    } catch (error) {
      usePersistence.setState({ state: "error", message: toHostError(error).message });
      dirty = true;
      return false;
    }
  }
  usePersistence.setState({ state: "saved", message: "" });
  return true;
}

/** Schreibt sofort alles Offene. Vor dem Schließen des Fensters aufrufen und abwarten. */
export function flush(): Promise<boolean> {
  clearTimeout(timer);
  if (!canWrite()) return Promise.resolve(false);
  dirty = true;
  writing ??= writeAll();
  return writing;
}

/** Strg+S: übernimmt auch getippten Text, wenn Autosave aus ist. */
export function saveNow(): Promise<boolean> {
  commitEdits();
  return flush();
}

function schedule() {
  if (!canWrite()) return;
  dirty = true;
  if (!writing) usePersistence.setState({ state: "pending" });
  clearTimeout(timer);
  timer = setTimeout(() => void flush(), delay());
}

useSettings.subscribe(schedule);
useProjects.subscribe((state, before) => {
  if (
    state.projects !== before.projects ||
    state.currentId !== before.currentId ||
    state.unsaved !== before.unsaved
  )
    schedule();
});

/** Lädt die gespeicherten Daten. Erst danach wird gespeichert. */
export async function loadState(): Promise<void> {
  try {
    const json = await storage.load();
    if (json) apply(normalizeDb(JSON.parse(json), { keepTrust: true }));
    usePersistence.setState({
      state: "saved",
      message: "",
      bytes: json ? byteLength(json) : 0,
    });
  } catch (error) {
    usePersistence.setState({
      state: "load-error",
      message: `Deine gespeicherten Daten konnten nicht gelesen werden: ${toHostError(error).message}`,
    });
  }
}

/** Nach einem Ladefehler: unlesbare Daten aufgeben und neu anfangen. */
export function startFresh(): Promise<boolean> {
  usePersistence.setState({ state: "pending", message: "" });
  return flush();
}

/** Sicherung aller Daten, auch wenn Chats sonst nicht gespeichert werden. */
export function backupFile(): { name: string; json: string } {
  const { projects, currentId } = useProjects.getState();
  return {
    name: `blockforge-sicherung-${new Date().toISOString().slice(0, 10)}.json`,
    json: JSON.stringify({ settings: getSettings(), projects, current: currentId }, null, 2),
  };
}

/** Ersetzt alle Daten durch eine geprüfte Sicherung (`parseBackup`). */
export function restoreBackup(db: Db): Promise<boolean> {
  if (usePersistence.getState().state === "load-error")
    usePersistence.setState({ state: "pending", message: "" });
  apply(db);
  return flush();
}

/** Löscht alle Daten auf der Platte und im Speicher. */
export async function wipeData(): Promise<void> {
  clearTimeout(timer);
  dirty = false;
  await writing;
  if (inApp) await host.wipe();
  else localStorage.removeItem(BROWSER_KEY);
  usePersistence.setState({ state: "loading" });
  apply(emptyDb());
  lastJson = null;
  dirty = false;
  usePersistence.setState({ state: "saved", message: "", bytes: 0 });
}
