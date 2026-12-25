import type { SoftwareId } from "./software";

/** Pfad → Inhalt. Binärdateien beginnen mit „base64:“. */
export type Files = Record<string, string>;

export type ChatAttachment = { name: string; type: "image" | "text"; thumb: string };
export type ChatMessage = {
  id: string;
  role: "user" | "ai";
  text: string;
  ts: number;
  /** Herkunft der Antwort, zum Beispiel „KI-generiert • MiMo 9B“ */
  src: string;
  /** Geänderte Dateien */
  changed: string[];
  atts: ChatAttachment[];
};
export type Snapshot = { id: string; n: number; label: string; ts: number; files: Files };
export type Project = {
  id: string;
  name: string;
  sw: SoftwareId;
  ver: string;
  created: number;
  updated: number;
  files: Files;
  chat: ChatMessage[];
  /** Neuester Stand zuerst */
  history: Snapshot[];
  /** Fingerabdruck der Build-Skripte, denen der Nutzer vertraut */
  trusted?: string;
};

/** Anhang im Eingabefeld, noch nicht gesendet. */
export type Attachment = { id: string; name: string } & (
  | { type: "text"; content: string }
  /** data: verkleinertes Bild für die KI (base64), original: Dateiinhalt „base64:…“ */
  | { type: "image"; data: string; thumb: string; original: string }
);

export const MAX_FILE_BYTES = 1e6;
export const MAX_PROJECT_NAME = 40;

const BASE64 = "base64:";
export const isBinary = (content: string) => content.startsWith(BASE64);
export const isImagePath = (path: string) => /\.(png|jpe?g|gif|webp)$/i.test(path);
export const baseName = (path: string) => path.split("/").pop() ?? path;

export function bytesToBase64(bytes: Uint8Array): string {
  let text = "";
  for (let i = 0; i < bytes.length; i += 32768)
    text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(text);
}

export function contentToBytes(content: string): Uint8Array {
  if (!isBinary(content)) return new TextEncoder().encode(content);
  return Uint8Array.from(atob(content.slice(BASE64.length)), (c) => c.charCodeAt(0));
}

/** UTF-16 erkennt man an den ersten zwei Bytes, die Windows PowerShell speichert Logs so. */
function decodeUtf16(bytes: Uint8Array): string | null {
  const encoding = { "255,254": "utf-16le", "254,255": "utf-16be" }[bytes.subarray(0, 2).join()];
  return encoding ? new TextDecoder(encoding).decode(bytes) : null;
}

export function bytesToContent(path: string, bytes: Uint8Array): string {
  const utf16 = isImagePath(path) ? null : decodeUtf16(bytes);
  if (utf16 !== null && !utf16.includes("\0") && !isBinary(utf16)) return utf16;
  if (!isImagePath(path) && !bytes.subarray(0, 8000).includes(0)) {
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      // Text, der selbst mit „base64:“ beginnt, würde sonst als Binärdatei gelesen
      if (!isBinary(text)) return text;
    } catch {
      // kein gültiges UTF-8, also binär ablegen
    }
  }
  return BASE64 + bytesToBase64(bytes);
}

/** data:-Adresse für die Bildanzeige oder null. */
export function imageUrl(path: string, content: string): string | null {
  if (!isImagePath(path) || !isBinary(content)) return null;
  const type = (path.split(".").pop() ?? "").toLowerCase().replace("jpg", "jpeg");
  return `data:image/${type};base64,${content.slice(BASE64.length)}`;
}

// Unter Windows zeigen „build.gradle.“, „CON“ und „BUILD~1.GRA“ auf andere Dateien als der Name sagt.
const WINDOWS_ALIAS =
  /(^|\/)(con|prn|aux|nul|com\d|lpt\d)(\.[^/]*)?(\/|$)|[. ](\/|$)|~\d[^/]*(\/|$)/i;

/** Prüft und vereinheitlicht einen Projektpfad. null = nicht erlaubt. */
export function cleanPath(input: string): string | null {
  const path = input.trim().replace(/\\/g, "/").replace(/^\.\//, "");
  if (!path || path.length > 200) return null;
  if (/^\/|^[a-z]:|(^|\/)\.\.?(\/|$)|\/\/|\/$|[<>"|?*:`']/i.test(path)) return null;
  if ([...path].some((c) => c < " ")) return null;
  if (/(^|\/)__proto__(\/|$)/.test(path) || WINDOWS_ALIAS.test(path)) return null;
  return path;
}

const MAIN_CLASS = /extends JavaPlugin|implements ModInitializer|@Mod\(|@Plugin\(|extends Plugin/;

export function mainFile(files: Files): string | null {
  const names = Object.keys(files);
  return (
    names.find((n) => n.endsWith(".java") && MAIN_CLASS.test(files[n] ?? "")) ??
    names.find((n) => /main\.|load\.mcfunction/i.test(n)) ??
    names[0] ??
    null
  );
}

/** Neue oder geänderte Dateien, ohne gelöschte. */
export const changedFiles = (before: Files, after: Files) =>
  Object.keys(after).filter((path) => before[path] !== after[path]);

export const sameFiles = (a: Files, b: Files) =>
  a === b || (Object.keys(a).length === Object.keys(b).length && changedFiles(a, b).length === 0);

/** Windows erlaubt keine Datei und keinen Ordner mit demselben Namen. */
export function clashesWithFolder(files: Files, path: string): boolean {
  const lower = path.toLowerCase();
  return Object.keys(files).some((name) => {
    const other = name.toLowerCase();
    return other.startsWith(`${lower}/`) || lower.startsWith(`${other}/`);
  });
}

/** Sucht eine Datei ohne Rücksicht auf Groß-/Kleinschreibung, so wie Windows. */
export function findPath(files: Files, path: string): string | null {
  if (Object.hasOwn(files, path)) return path;
  const lower = path.toLowerCase();
  return Object.keys(files).find((name) => name.toLowerCase() === lower) ?? null;
}
