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
/** Größter Zeitpunkt, den `Date` darstellen kann */
const MAX_TIME = 8.64e15;
const time = (value: unknown, fallback: number) => {
  const ts = Number(value);
  return ts > 0 && ts <= MAX_TIME ? ts : fallback;
};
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
  ts: time(m.ts, 0),
  src: text(m.src),
  changed: Array.isArray(m.changed) ? m.changed.map((path) => text(path)) : [],
  atts: records(m.atts).map(cleanAttachment),
});

const cleanSnapshot = (h: Raw): Snapshot => ({
  id: id(h.id),
  n: number(h.n, 1),
  label: text(h.label),
  ts: time(h.ts, 0),
  files: cleanFiles(h.files),
});

function cleanProject(p: Raw, keepTrust: boolean): Project | null {
  if (!isSoftware(p.sw)) return null;
  const project: Project = {
    id: id(p.id),
    name: text(p.name).trim().slice(0, MAX_PROJECT_NAME) || "Projekt",
    sw: p.sw,
    ver: text(p.ver).replace(/[^\w.-]/g, ""),
    created: time(p.created, Date.now()),
    updated: time(p.updated, Date.now()),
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
  // Ältere Versionen würden unbekannte Projekte und Felder beim nächsten Speichern löschen
  if (Number(record(data.settings).v) > DEFAULT_SETTINGS.v)
    throw new Error(
      "Die Daten stammen aus einer neueren Version von BlockForge AI. Bitte aktualisiere die App.",
    );
  const seen = new Set<string>();
  const projects = records(data.projects).flatMap((raw) => {
    const project = cleanProject(raw, keepTrust);
    if (!project) return [];
    if (seen.has(project.id)) project.id = uid();
    seen.add(project.id);
    return [project];
  });
  const current = projects.find((p) => p.id === data.current) ?? projects[0];
  const settings = normalizeSettings(data.settings);
  // Eine fremde Sicherung darf Claude keine Rechte geben
  if (!keepTrust) Object.assign(settings, { agentAccess: "ask", claudeConsent: false });
  return { settings, projects, current: current?.id ?? null };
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

/** JSON je Objekt. Projekte und Stände sind unveränderlich, nur geänderte werden neu umgewandelt. */
type JsonCache = WeakMap<object, string>;
const snapshotJson: JsonCache = new WeakMap();
/** Hängt davon ab, welche Chat-Inhalte gespeichert werden. */
let projectJson: { mode: string; cache: JsonCache } = { mode: "", cache: new WeakMap() };

function cached(cache: JsonCache, value: object, build: () => string): string {
  const json = cache.get(value) ?? build();
  cache.set(value, json);
  return json;
}

/** Entfernt, was laut Einstellungen nicht gespeichert werden soll. */
export function serializeDb({ settings, projects, current }: Db): string {
  const strip = (chat: ChatMessage[]) => {
    if (!settings.saveChat) return [];
    if (settings.saveThumbs) return chat;
    return chat.map((m) => ({ ...m, atts: m.atts.map((a) => ({ ...a, thumb: "" })) }));
  };
  const mode = `${settings.saveChat} ${settings.saveThumbs}`;
  if (projectJson.mode !== mode) projectJson = { mode, cache: new WeakMap() };
  const toJson = ({ chat, history, ...rest }: Project) => {
    const stands = history.map((h) => cached(snapshotJson, h, () => JSON.stringify(h)));
    const head = JSON.stringify({ ...rest, chat: strip(chat) });
    return `${head.slice(0, -1)},"history":[${stands.join()}]}`;
  };
  const list = projects.map((p) => cached(projectJson.cache, p, () => toJson(p)));
  return `{"settings":${JSON.stringify(settings)},"projects":[${list.join()}],"current":${JSON.stringify(current)}}`;
}
