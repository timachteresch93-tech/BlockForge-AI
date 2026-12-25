import { type Files, isBinary } from "./project";

export type PluginCommand = { name: string; desc: string; usage: string; perm: string };

/** Entfernt Anführungszeichen und Kommentar um einen einzeiligen YAML-Wert. */
function yamlScalar(raw: string): string {
  const value = raw.trim();
  const quoted = value.match(/^"((?:\\.|[^"\\])*)"|^'((?:''|[^'])*)'/);
  if (quoted) return quoted[1]?.replace(/\\(.)/g, "$1") ?? quoted[2]?.replace(/''/g, "'") ?? "";
  return value.replace(/\s+#.*$/, "");
}

const indentOf = (line: string) => line.length - line.trimStart().length;

/** Befehle aus dem Text einer plugin.yml. */
export function parseCommands(yml: string): PluginCommand[] {
  const lines = yml.split(/\r?\n/);
  const start = lines.findIndex((line) => /^commands:/.test(line));
  if (start < 0) return [];
  const commands: PluginCommand[] = [];
  let level = 0;
  for (const line of lines.slice(start + 1)) {
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    const indent = indentOf(line);
    if (!indent) break;
    level ||= indent;
    const entry = line.match(/^\s+["']?([\w-]+)["']?:(.*)$/);
    if (!entry) continue;
    const [, key = "", value = ""] = entry;
    const current = commands.at(-1);
    if (indent === level) commands.push({ name: key, desc: "", usage: `/${key}`, perm: "" });
    else if (!current) continue;
    else if (key === "description") current.desc = yamlScalar(value);
    else if (key === "usage") current.usage = yamlScalar(value) || current.usage;
    else if (key === "permission") current.perm = yamlScalar(value);
  }
  return commands;
}

/** Fügt fertige Befehlseinträge oben unter „commands:“ ein und legt den Abschnitt bei Bedarf an. */
export function insertCommands(yml: string, entries: string): string {
  const text = /^commands:/m.test(yml) ? yml : `${yml.trimEnd()}\ncommands:\n`;
  return text.replace(/^commands:([^\n]*)(\n|$)/m, (_, rest: string) => {
    const comment = rest.match(/\s*#.*$/)?.[0] ?? "";
    return `commands:${comment}\n${entries}`;
  });
}

const findText = (files: Files, name: RegExp) => {
  const content = files[Object.keys(files).find((n) => name.test(n)) ?? ""];
  return content === undefined || isBinary(content) ? "" : content;
};

export const ymlCommands = (files: Files) => parseCommands(findText(files, /(^|\/)plugin\.yml$/));

export type ShopItem = { name: string; price: number };
/** Artikel des Shop-Bausteins aus der config.yml, höchstens so viele wie das Menü Plätze hat. */
export function shopItems(files: Files): ShopItem[] {
  const config = findText(files, /(^|\/)config\.yml$/);
  const block = config.match(/^ {2}preise:\r?\n((?: {4}.*\n?)*)/m)?.[1] ?? "";
  return [...block.matchAll(/^ {4}(\w+):\s*(\d+)/gm)]
    .slice(0, 27)
    .map((m) => ({ name: m[1] ?? "", price: Number(m[2]) }));
}
