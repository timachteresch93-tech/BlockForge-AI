import { uid } from "./format";
import {
  type ChatAttachment,
  type ChatMessage,
  cleanPath,
  type Files,
  MAX_PROJECT_NAME,
  type Project,
  type Snapshot,
} from "./project";
import { DEFAULT_SETTINGS, normalizeSettings, type Settings } from "./settings";
import { isSoftware } from "./software";

/** Gespeicherte Daten, zugleich das Format der Sicherungsdateien. */
export type Db = { settings: Settings; projects: Project[]; current: string | null };

export const emptyDb = (): Db => ({
  settings: { ...DEFAULT_SETTINGS, legal: { ...DEFAULT_SETTINGS.legal } },
  projects: [],
  current: null,
});

type Raw = Record<string, unknown>;
const record = (value: unknown): Raw =>
  typeof value === "object" && value && !Array.isArray(value) ? (value as Raw) : {};
const records = (value: unknown): Raw[] =>
  Array.isArray(value) ? value.filter((v) => typeof v === "object" && v).map(record) : [];
const text = (value: unknown, fallback = "") =>
  typeof value === "string" || typeof value === "number" ? String(value) : fallback;
const number = (value: unknown, fallback: number) => Number(value) || fallback;
const id = (value: unknown) =>
  typeof value === "string" && /^[a-z0-9]+$/.test(value) ? value : uid();

const cleanFiles = (value: unknown): Files =>
  Object.fromEntries(
    Object.entries(record(value)).filter(
      (entry): entry is [string, string] =>
        cleanPath(entry[0]) === entry[0] && typeof entry[1] === "string",
    ),
  );

const THUMB = /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/;

const cleanAttachment = (a: Raw): ChatAttachment => ({
  name: text(a.name),
  type: a.type === "image" ? "image" : "text",
  thumb: typeof a.thumb === "string" && THUMB.test(a.thumb) ? a.thumb : "",
});

const cleanMessage = (m: Raw): ChatMessage => ({
  id: id(m.id),
  role: m.role === "user" ? "user" : "ai",
  text: text(m.text),
  ts: number(m.ts, 0),
  src: text(m.src),
  changed: Array.isArray(m.changed) ? m.changed.map((path) => text(path)) : [],
  atts: records(m.atts).map(cleanAttachment),
});

const cleanSnapshot = (h: Raw): Snapshot => ({
  id: id(h.id),
  n: number(h.n, 1),
  label: text(h.label),
  ts: number(h.ts, 0),
  files: cleanFiles(h.files),
});

function cleanProject(p: Raw, keepTrust: boolean): Project | null {
  if (!isSoftware(p.sw)) return null;
  const project: Project = {
    id: id(p.id),
    name: text(p.name).trim().slice(0, MAX_PROJECT_NAME) || "Projekt",
    sw: p.sw,
    ver: text(p.ver).replace(/[^\w.-]/g, ""),
    created: number(p.created, Date.now()),
    updated: number(p.updated, Date.now()),
    files: cleanFiles(p.files),
    chat: records(p.chat)
      .filter((m) => typeof m.text === "string")
      .map(cleanMessage),
    history: records(p.history).map(cleanSnapshot),
  };
  if (keepTrust && typeof p.trusted === "string") project.trusted = p.trusted;
  return project;
}

/**
 * Bringt gespeicherte Daten und Sicherungen (auch aus Version 0.x) in das aktuelle Format.
 * `keepTrust` nur für eigene Daten: Eine fremde Sicherung darf Build-Skripte nicht freigeben.
 */
export function normalizeDb(input: unknown, { keepTrust = false } = {}): Db {
  const data = record(input);
  const seen = new Set<string>();
  const projects = records(data.projects).flatMap((raw) => {
    const project = cleanProject(raw, keepTrust);
    if (!project) return [];
    if (seen.has(project.id)) project.id = uid();
    seen.add(project.id);
    return [project];
  });
  const current = projects.find((p) => p.id === data.current) ?? projects[0];
  return { settings: normalizeSettings(data.settings), projects, current: current?.id ?? null };
}

/** Liest eine Sicherungsdatei. Wirft einen verständlichen Fehler. */
export function parseBackup(json: string): Db {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error("Die Datei ist kein gültiges JSON");
  }
  if (!Array.isArray(record(data).projects)) throw new Error("Keine BlockForge-Sicherung");
  return normalizeDb(data);
}

/** Entfernt, was laut Einstellungen nicht gespeichert werden soll. */
export function serializeDb({ settings, projects, current }: Db): string {
  const strip = (chat: ChatMessage[]) => {
    if (!settings.saveChat) return [];
    if (settings.saveThumbs) return chat;
    return chat.map((m) => ({ ...m, atts: m.atts.map((a) => ({ ...a, thumb: "" })) }));
  };
  return JSON.stringify({
    settings,
    projects: projects.map((p) => ({ ...p, chat: strip(p.chat) })),
    current,
  });
}
