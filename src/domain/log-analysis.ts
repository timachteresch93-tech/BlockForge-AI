import { baseName, type Files } from "./project";

export type LogFinding = { title: string; help: string };
export type LogReference = { file: string; line: number };
export type LogAnalysis = { items: LogFinding[]; refs: LogReference[] };

type Rule = [pattern: RegExp, title: string, help: (match: RegExpMatchArray) => string];

const RULES: Rule[] = [
  [
    /(?:UnsupportedClassVersionError[^\n]*?)?class file version (\d+)|UnsupportedClassVersionError/,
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
    /(?:UnknownDependencyException: )?(?:Unknown\/missing dependency plugins:? \[?|Unknown dependency )([\w, -]+)|UnknownDependencyException/,
    "Abhängigkeit fehlt",
    (m) => `Installiere das fehlende Plugin auf dem Server: ${m[1]?.trim() || "siehe Log"}`,
  ],
  [
    /requires [^\n]*? of (?:mod )?'?([\w -]+?)'?(?: \([\w-]+\))?, which is missing/,
    "Mod fehlt",
    (m) => `Installiere die fehlende Mod auf dem Server: ${m[1]}`,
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
    /IllegalStateException: Asynchronous|Asynchronous [^\n]{1,60}!|failed main thread check/,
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
  // Ohne bekanntes Muster hilft wenigstens die eigentliche Ursache, sie steht im letzten „Caused by“
  const cause =
    log.match(/Caused by: .+/g)?.at(-1) ?? log.match(/^.*?\b[\w.]+(?:Exception|Error): .+/m)?.[0];
  if (!items.length && cause)
    items.push({ title: "Ursache laut Log", help: cause.replace("Caused by: ", "").trim() });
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
