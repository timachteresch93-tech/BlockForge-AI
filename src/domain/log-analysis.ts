import { baseName, type Files } from "./project";

export type LogFinding = { title: string; help: string };
export type LogReference = { file: string; line: number };
export type LogAnalysis = { items: LogFinding[]; refs: LogReference[] };

type Rule = [pattern: RegExp, title: string, help: (match: RegExpMatchArray) => string];

const RULES: Rule[] = [
  [
    /class file version (\d+)|UnsupportedClassVersionError/,
    "Falsche Java-Version",
    (m) =>
      `Das Plugin wurde für ein neueres Java gebaut${m[1] ? ` (Java ${Number(m[1]) - 44})` : ""}, als der Server nutzt. Aktualisiere Java auf dem Server oder baue für eine ältere Version.`,
  ],
  [
    /Cannot find main class [`'"]?([\w.]+)/,
    "Hauptklasse nicht gefunden",
    (m) =>
      `Der Eintrag „main: ${m[1]}“ passt zu keiner Klasse. Package, Klassenname und plugin.yml müssen übereinstimmen.`,
  ],
  [
    /(?:Unknown\/missing dependency plugins|UnknownDependencyException)[:\s]*(.*)/,
    "Abhängigkeit fehlt",
    (m) => `Installiere das fehlende Plugin auf dem Server: ${m[1] || "siehe Log"}`,
  ],
  [
    /Cannot invoke "org\.bukkit\.command\.PluginCommand\.setExecutor/,
    "Befehl nicht registriert",
    () => "getCommand() liefert null. Trage den Befehl unter „commands:“ in der plugin.yml ein.",
  ],
  [
    /NullPointerException:?[ \t]*(.*)/,
    "Zugriff auf einen leeren Wert (null)",
    (m) => `${m[1] ? `${m[1]}. ` : ""}Prüfe den Wert vor der Benutzung auf null.`,
  ],
  [
    /NoSuchMethodError|NoSuchFieldError/,
    "Methode gibt es in dieser Version nicht",
    () =>
      "Das Plugin wurde für eine andere API-Version gebaut. Projekt-Version und Server-Version müssen passen.",
  ],
  [
    /(?:NoClassDefFoundError|ClassNotFoundException):?[ \t]*(\S*)/,
    "Klasse fehlt",
    (m) =>
      `Die Klasse ${m[1] ? `${m[1]} ` : ""}fehlt zur Laufzeit. Meist fehlt ein Plugin oder eine Bibliothek.`,
  ],
  [
    /not marked as supporting Folia/i,
    "Nicht für Folia freigegeben",
    () => "Ergänze „folia-supported: true“ und nutze nur Folia-sichere Aufrufe.",
  ],
  [
    /OutOfMemoryError/,
    "Zu wenig Arbeitsspeicher",
    () => "Gib dem Server mit -Xmx mehr RAM oder suche nach einem Speicherleck.",
  ],
  [
    /FAILED TO BIND TO PORT|Address already in use/i,
    "Port ist belegt",
    () => "Ein anderer Server nutzt den Port bereits. Beende ihn oder ändere server-port.",
  ],
  [
    /agree to the EULA/i,
    "EULA nicht akzeptiert",
    () => "Lies die Minecraft-EULA und setze danach eula=true in der eula.txt.",
  ],
  [
    /cannot find symbol|Symbol nicht gefunden/i,
    "Unbekannter Name im Code",
    () => "Import, Schreibweise oder API-Version stimmen nicht.",
  ],
  [
    /(?:incompatible types|Inkompatible Typen):?[ \t]*(.*)/i,
    "Falscher Datentyp",
    (m) => m[1] || "Wert und Variable haben verschiedene Typen.",
  ],
  [
    /ScannerException|while scanning|InvalidDescriptionException|Invalid plugin\.yml/,
    "YAML-Datei ungültig",
    () => "Prüfe Einrückungen, Doppelpunkte und Anführungszeichen. Tabs sind nicht erlaubt.",
  ],
  [
    /ConcurrentModificationException/,
    "Liste während des Durchlaufs geändert",
    () => "Nutze Iterator.remove() oder eine Kopie der Liste.",
  ],
  [
    /(?:Asynchronous|async).{0,40}(?:command|entity|chunk|block)|IllegalStateException: Asynchronous/i,
    "Aufruf im falschen Thread",
    () => "Bukkit-Aufrufe müssen in den Server-Thread. Nutze den Scheduler.",
  ],
];

const MAX_REFERENCES = 8;

/** Sucht bekannte Fehlermuster und Stellen, die auf Dateien des Projekts zeigen. */
export function analyzeLog(log: string, files: Files = {}): LogAnalysis {
  const items = RULES.flatMap(([pattern, title, help]) => {
    const match = log.match(pattern);
    return match ? [{ title, help: help(match) }] : [];
  });
  const refs: LogReference[] = [];
  for (const match of log.matchAll(/(?:\(|\s|\/|\\|^)([\w$]+\.java):\[?(\d+)/gm)) {
    const line = Number(match[2]);
    const file = Object.keys(files).find((path) => baseName(path) === match[1]);
    if (file && !refs.some((r) => r.file === file && r.line === line)) refs.push({ file, line });
    if (refs.length === MAX_REFERENCES) break;
  }
  return { items, refs };
}

/** Compilerfehler, die sich im Code beheben lassen (javac englisch und deutsch, Kotlin). */
export const isCompileError = (log: string) => /(?:error|fehler):|^e: /im.test(log);
