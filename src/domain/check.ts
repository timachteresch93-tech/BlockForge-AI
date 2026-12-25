import { insertCommands, parseCommands } from "./plugin-info";
import { baseName, type Files, isBinary, mainFile, sameFiles } from "./project";
import { type Family, javaFor, SOFTWARE, type SoftwareId } from "./software";
import { createFiles } from "./templates";
import type { TemplateOptions } from "./templates/create-files";

export type Checkable = { name: string; sw: SoftwareId; ver: string; files: Files };
export type Issue = {
  level: "error" | "warn";
  /** Betroffene Datei, leer wenn das ganze Projekt gemeint ist */
  file: string;
  msg: string;
  /** Vorhanden, wenn der Fehler automatisch behebbar ist. Liefert neue Dateien. */
  fix?: (files: Files) => Files;
};

export const isError = (issue: Issue) => issue.level === "error";
export const describeIssue = ({ file, msg }: Issue) => (file ? `${baseName(file)}: ${msg}` : msg);

const edit =
  (path: string, change: (text: string) => string) =>
  (files: Files): Files => ({ ...files, [path]: change(files[path] ?? "") });

const STRINGS_AND_COMMENTS = /\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g;
const blank = (text: string) => text.replace(/[^\n]/g, " ");
/** Ersetzt Texte und Kommentare durch Leerzeichen, Zeilen bleiben erhalten. */
const stripCode = (code: string) =>
  code.replace(/"""[\s\S]*?"""/g, blank).replace(STRINGS_AND_COMMENTS, blank);
const stripComments = (code: string) =>
  code.replace(STRINGS_AND_COMMENTS, (m) => (m.startsWith("/") ? blank(m) : m));

const count = (text: string, char: string) => text.split(char).length - 1;

function checkBrackets(path: string, code: string): Issue[] {
  const issues: Issue[] = [];
  const pairs = [
    ["{", "}", "geschweifte Klammern"],
    ["(", ")", "runde Klammern"],
  ] as const;
  for (const [open, close, label] of pairs) {
    const opened = count(code, open);
    const closed = count(code, close);
    if (opened === closed) continue;
    const missing = open === "{" ? opened - closed : 0;
    issues.push({
      level: "error",
      file: path,
      msg: `Ungleiche ${label}: ${opened} geöffnet, ${closed} geschlossen.`,
      fix:
        missing > 0
          ? edit(path, (text) => `${text.trimEnd()}${"\n}".repeat(missing)}\n`)
          : undefined,
    });
  }
  return issues;
}

function checkJava(path: string, code: string): Issue[] {
  const issues: Issue[] = [];
  const declared = code.match(/^\s*package\s+([\w.]+)/m)?.[1];
  const wanted = path.match(/src\/main\/java\/(.+)\/[^/]+$/)?.[1]?.replace(/\//g, ".");
  if (wanted && declared !== wanted) {
    issues.push({
      level: "error",
      file: path,
      msg: `Package „${declared ?? "fehlt"}“ passt nicht zum Ordner „${wanted}“.`,
      fix: edit(path, (text) =>
        declared
          ? text.replace(`package ${declared}`, `package ${wanted}`)
          : `package ${wanted};\n\n${text}`,
      ),
    });
  }
  const type = code.match(
    /public\s+(?:(?:final|abstract|sealed|non-sealed|strictfp)\s+)*(?:class|interface|enum|record)\s+(\w+)/,
  )?.[1];
  if (type && type !== baseName(path).replace(".java", "")) {
    issues.push({
      level: "error",
      file: path,
      msg: `Die öffentliche Klasse „${type}“ muss in ${type}.java stehen.`,
    });
  }
  return issues;
}

function checkFile(path: string, text: string): Issue[] {
  const issues: Issue[] = [];
  if (/\.(java|php)$/.test(path)) {
    const code = stripCode(text);
    issues.push(...checkBrackets(path, code));
    if (path.endsWith(".java")) issues.push(...checkJava(path, code));
  }
  if (/\.json$|\.mcmeta$/.test(path)) {
    try {
      JSON.parse(text);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      issues.push({ level: "error", file: path, msg: `Ungültiges JSON: ${reason}` });
    }
  }
  if (/\.ya?ml$/.test(path) && /^ *\t/m.test(text)) {
    issues.push({
      level: "error",
      file: path,
      msg: "YAML darf keine Tabs zur Einrückung enthalten.",
      fix: edit(path, (yml) => yml.replace(/^[ \t]+/gm, (m) => m.replace(/\t/g, "  "))),
    });
  }
  return issues;
}

/** Pflichtdatei je Plattform: Suchmuster und Name für die Meldung */
const REQUIRED: Partial<Record<Family, [RegExp, string]>> = {
  bukkit: [/(^|\/)(plugin|paper-plugin)\.yml$/, "plugin.yml"],
  bungee: [/(^|\/)(bungee|plugin)\.yml$/, "bungee.yml"],
  nukkit: [/(^|\/)plugin\.yml$/, "plugin.yml"],
  pocketmine: [/^plugin\.yml$/, "plugin.yml"],
  fabric: [/(fabric|quilt)\.mod\.json$/, "fabric.mod.json"],
  forge: [/META-INF\/mods\.toml$/, "META-INF/mods.toml"],
  neoforge: [/META-INF\/(neoforge\.)?mods\.toml$/, "META-INF/neoforge.mods.toml"],
  datapack: [/^pack\.mcmeta$/, "pack.mcmeta"],
  cuberite: [/^main\.lua$/i, "main.lua"],
  geyser: [/extension\.yml$/, "extension.yml"],
  sponge: [/sponge_plugins\.json$/, "sponge_plugins.json"],
};

function checkDescriptor(path: string, files: Files): Issue[] {
  const yml = files[path] ?? "";
  const issues: Issue[] = [];
  for (const key of ["name", "version", "main"]) {
    if (new RegExp(`^${key}:[ \\t]*[^\\s#]`, "m").test(yml)) continue;
    const setVersion = edit(path, (text) =>
      /^version:/m.test(text)
        ? text.replace(/^version:.*$/m, "version: '1.0.0'")
        : `version: '1.0.0'\n${text}`,
    );
    issues.push({
      level: "error",
      file: path,
      msg: `Pflichtfeld „${key}“ fehlt.`,
      fix: key === "version" ? setVersion : undefined,
    });
  }
  const main = yml.match(/^main:[ \t]*['"]?([\w.]+)/m)?.[1];
  if (main && files[`src/main/java/${main.replace(/\./g, "/")}.java`] === undefined) {
    const real = mainFile(files)?.match(/^src\/main\/java\/(.+)\.java$/)?.[1];
    issues.push({
      level: "error",
      file: path,
      msg: `Hauptklasse ${main} wurde nicht gefunden.`,
      fix: real
        ? edit(path, (text) => text.replace(/^main:.*$/m, `main: ${real.replace(/\//g, ".")}`))
        : undefined,
    });
  }
  return issues;
}

function checkCommands(path: string, files: Files, javaFiles: string[]): Issue[] {
  const known = new Set(parseCommands(files[path] ?? "").map((c) => c.name));
  const issues: Issue[] = [];
  for (const file of javaFiles) {
    const code = stripComments(files[file] ?? "");
    for (const [, name = ""] of code.matchAll(/getCommand\(\s*"([\w-]+)"\s*\)/g)) {
      if (known.has(name)) continue;
      known.add(name);
      const entry = `  ${name}:\n    description: "Befehl /${name}"\n    usage: "/${name}"\n`;
      issues.push({
        level: "error",
        file,
        msg: `Befehl /${name} fehlt in ${path}.`,
        fix: edit(path, (yml) => insertCommands(yml, entry)),
      });
    }
  }
  return issues;
}

function checkFolia(path: string | undefined, files: Files, javaFiles: string[]): Issue[] {
  const issues: Issue[] = [];
  if (path && !/^folia-supported:\s*true/m.test(files[path] ?? "")) {
    issues.push({
      level: "error",
      file: path,
      msg: "Für Folia fehlt „folia-supported: true“.",
      fix: edit(
        path,
        (yml) => `${yml.replace(/^folia-supported:.*\n?/m, "").trimEnd()}\nfolia-supported: true\n`,
      ),
    });
  }
  for (const file of javaFiles) {
    if (/getScheduler\(\)|\.teleport\(/.test(stripCode(files[file] ?? "")))
      issues.push({
        level: "warn",
        file,
        msg: "Bukkit-Scheduler und teleport() funktionieren unter Folia nicht. Nutze Regions-Scheduler und teleportAsync().",
      });
  }
  return issues;
}

/** Findet typische Strukturfehler. Ersetzt keinen Compiler. */
export function checkProject(project: Checkable, options: TemplateOptions = {}): Issue[] {
  const { files, sw, ver, name } = project;
  const { family } = SOFTWARE[sw];
  const texts = Object.keys(files).filter((path) => !isBinary(files[path] ?? ""));
  if (!Object.keys(files).length)
    return [{ level: "error", file: "", msg: "Das Projekt enthält keine Dateien." }];

  const issues = texts.flatMap((path) => checkFile(path, files[path] ?? ""));
  const javaFiles = texts.filter((path) => path.endsWith(".java"));

  const required = REQUIRED[family];
  const matches = texts.filter((path) => required?.[0].test(path));
  const descriptor = matches.find((path) => baseName(path) === "plugin.yml") ?? matches[0];
  if (required && !descriptor)
    issues.push({ level: "error", file: "", msg: `Pflichtdatei fehlt: ${required[1]}` });
  if (descriptor && ["bukkit", "bungee", "nukkit", "geyser"].includes(family))
    issues.push(...checkDescriptor(descriptor, files));
  if (descriptor && family === "bukkit")
    issues.push(...checkCommands(descriptor, files, javaFiles));
  if (sw === "Folia") issues.push(...checkFolia(descriptor, files, javaFiles));

  if (javaFor(sw, ver) && !texts.some((n) => /(^|\/)(build\.gradle(\.kts)?|pom\.xml)$/.test(n))) {
    issues.push({
      level: "error",
      file: "",
      msg: "Build-Datei fehlt (build.gradle oder pom.xml).",
      fix: (current) => ({
        ...current,
        "build.gradle": createFiles(name, sw, ver, options)["build.gradle"] ?? "",
      }),
    });
  }
  return issues;
}

/** Behebt nacheinander alles Behebbare. Die Eingabe bleibt unverändert. */
export function autoFix(
  project: Checkable,
  options: TemplateOptions = {},
): { files: Files; fixed: string[] } {
  let files = project.files;
  const fixed: string[] = [];
  // Obergrenze nur als Schutz, falls sich zwei Korrekturen gegenseitig aufheben
  while (fixed.length < 200) {
    const before = files;
    for (const issue of checkProject({ ...project, files }, options)) {
      if (!isError(issue) || !issue.fix) continue;
      const next = issue.fix(files);
      if (sameFiles(files, next)) continue;
      files = next;
      fixed.push(issue.msg);
      break;
    }
    if (files === before) break;
  }
  return { files, fixed };
}
