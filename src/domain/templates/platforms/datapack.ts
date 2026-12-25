import type { Files } from "../../project";
import { atLeast, PACK_FORMAT } from "../../software";
import type { TemplateContext } from "../context";
export function datapack({ ver, slug, safe }: TemplateContext): Files {
  const files: Files = {};
  const pf = PACK_FORMAT[ver] ?? "",
    major = Number.parseInt(pf, 10),
    fn = atLeast(ver, "1.21") ? "function" : "functions";
  files["pack.mcmeta"] =
    `${JSON.stringify({ pack: major >= 82 ? { description: safe, min_format: pf.split(".").map(Number), max_format: pf.split(".").map(Number) } : { pack_format: major, description: safe } }, null, 2)}\n`;
  files[`data/${slug}/${fn}/load.mcfunction`] =
    `tellraw @a {"text":"${safe} wurde geladen.","color":"green"}\n`;
  files[`data/${slug}/${fn}/tick.mcfunction`] = `# Läuft 20-mal pro Sekunde\n`;
  files[`data/minecraft/tags/${fn}/load.json`] =
    `${JSON.stringify({ values: [`${slug}:load`] }, null, 2)}\n`;
  files[`data/minecraft/tags/${fn}/tick.json`] =
    `${JSON.stringify({ values: [`${slug}:tick`] }, null, 2)}\n`;
  return files;
}
