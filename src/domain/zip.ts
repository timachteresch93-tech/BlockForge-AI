import { unzipSync, zipSync } from "fflate";
import {
  bytesToContent,
  clashesWithFolder,
  cleanPath,
  contentToBytes,
  type Files,
  findPath,
  MAX_FILE_BYTES,
} from "./project";
import { isSoftware, pickVersion, SOFTWARE, type SoftwareId } from "./software";

export const MAX_ZIP_FILES = 500;
export const MAX_ZIP_BYTES = 8e6;

export function makeZip(files: Files): Uint8Array {
  const entries = Object.entries(files).map(([path, content]) => [path, contentToBytes(content)]);
  return zipSync(Object.fromEntries(entries));
}

/** Müll von Betriebssystemen, zählt nicht zum Projekt und wird nicht gemeldet. */
const isJunk = (name: string) => /(^|\/)(__MACOSX\/|\.DS_Store$|Thumbs\.db$)/.test(name);

/** Build-Ausgaben, Versionsverwaltung und fertige Programme gehören nicht ins Projekt. */
export function isIgnoredPath(path: string): boolean {
  if (/(^|\/)(\.git|\.gradle|\.idea|node_modules)\//.test(path)) return true;
  // „build“ und „target“ sind innerhalb von src gültige Paketnamen
  if (/(^|\/)(build|target)\//.test(path.replace(/(^|\/)src\/.*/, "$1"))) return true;
  return /\.(jar|class|exe|dll)$/i.test(path);
}

/** Ein gemeinsamer Oberordner im Archiv wird entfernt, außer er gehört zum Projektaufbau. */
function commonFolder(names: string[]): string {
  const first = names[0];
  if (!first?.includes("/")) return "";
  const top = `${first.split("/")[0]}/`;
  return top !== "src/" && top !== "data/" && names.every((n) => n.startsWith(top)) ? top : "";
}

/**
 * Entpackt ein Archiv. Die Grenzen werden vor dem Entpacken jedes Eintrags geprüft. fflate schreibt
 * nie mehr als die angemeldete Größe, ein falscher Eintrag kann den Speicher also nicht füllen.
 */
export function readZip(archive: Uint8Array): { files: Files; skipped: string[] } {
  let count = 0;
  let total = 0;
  let limit = "";
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(archive, {
      filter: ({ name, size, originalSize }) => {
        if (name.endsWith("/") || isJunk(name)) return false;
        count++;
        total += Math.max(size, originalSize);
        if (count > MAX_ZIP_FILES) limit = `Mehr als ${MAX_ZIP_FILES} Dateien im Archiv`;
        else if (total > MAX_ZIP_BYTES) limit = "Archiv ist entpackt größer als 8 MB";
        if (limit) throw new Error(limit);
        return true;
      },
    });
  } catch {
    throw new Error(limit || "Keine gültige ZIP-Datei");
  }

  const names = Object.keys(entries);
  const top = commonFolder(names);
  const files: Files = {};
  const skipped: string[] = [];
  for (const name of names) {
    const bytes = entries[name];
    const path = cleanPath(name.slice(top.length));
    const usable = path && bytes && bytes.length <= MAX_FILE_BYTES && !isIgnoredPath(path);
    // Namen, die sich nur in Groß-/Kleinschreibung unterscheiden, wären unter Windows dieselbe Datei
    if (usable && !findPath(files, path) && !clashesWithFolder(files, path))
      files[path] = bytesToContent(path, bytes);
    else skipped.push(name);
  }
  return { files, skipped };
}

const BY_FILE: [RegExp, SoftwareId][] = [
  [/neoforge\.mods\.toml/, "NeoForge"],
  [/mods\.toml/, "Forge"],
  [/quilt\.mod\.json/, "Quilt"],
  [/fabric\.mod\.json/, "Fabric"],
  [/sponge_plugins\.json/, "SpongeVanilla"],
  [/(^|\/)extension\.yml$/m, "Geyser"],
  [/Info\.lua/, "Cuberite"],
  [/\.php$/m, "PocketMine-MP"],
];
const BY_SOURCE: [RegExp, SoftwareId][] = [
  [/velocitypowered/, "Velocity"],
  [/cn\.nukkit/, "PowerNukkitX"],
  [/net\.minestom/, "Minestom"],
  [/dev\.folia:folia-api/, "Folia"],
];

function detectSoftware(names: string, source: string): SoftwareId {
  if (/mods\.toml/.test(names) && /net\.neoforged/.test(source)) return "NeoForge";
  const byFile = BY_FILE.find(([pattern]) => pattern.test(names));
  if (byFile) return byFile[1];
  if (/pack\.mcmeta/.test(names) && /mcfunction/.test(names)) return "Vanilla";
  const bySource = BY_SOURCE.find(([pattern]) => pattern.test(source));
  if (bySource) return bySource[1];
  if (/bungee\.yml/.test(names)) return "BungeeCord";
  return /spigot-api/.test(source) && !/paper-api/.test(source) ? "Spigot" : "Paper";
}

const VERSION =
  /(?:paper-api|folia-api|spigot-api|velocity-api|com\.mojang:minecraft|forge:forge|minecraft_version|minecraft-version)[^\d\n]{1,20}(\d+\.\d+(?:\.\d+)?)/g;

/** Erkennt Plattform und Version eines importierten Projekts. */
export function detectPlatform(files: Files): { sw: SoftwareId; ver: string } {
  // Eigene Exporte nennen beides in der README
  const own = files["README.md"]?.match(/^Plattform: (\S+) (\S+)$/m);
  if (own && isSoftware(own[1]) && own[2] && SOFTWARE[own[1]].versions.includes(own[2]))
    return { sw: own[1], ver: own[2] };
  const source = Object.values(files)
    .filter((content) => !content.startsWith("base64:"))
    .join("\n")
    .slice(0, 400_000);
  const sw = detectSoftware(Object.keys(files).join("\n"), source);
  const found = [...source.matchAll(VERSION)].map((m) => m[1] ?? "");
  return {
    sw,
    ver: pickVersion(
      sw,
      found.find((v) => SOFTWARE[sw].versions.includes(v)),
    ),
  };
}
