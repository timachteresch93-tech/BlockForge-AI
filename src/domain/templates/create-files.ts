import type { Files } from "../project";
import { atLeast, type Family, javaFor, SOFTWARE, type SoftwareId } from "../software";
import type { TemplateContext } from "./context";
import { mainClassOf, slugOf } from "./names";
import { geyser, nukkit, pocketmine } from "./platforms/bedrock";
import { bukkit } from "./platforms/bukkit";
import { cuberite } from "./platforms/cuberite";
import { datapack } from "./platforms/datapack";
import { fabric } from "./platforms/fabric";
import { forge } from "./platforms/forge";
import { minestom } from "./platforms/minestom";
import { bungee, velocity } from "./platforms/proxy";
import { sponge } from "./platforms/sponge";

const PLATFORMS: Record<Family, (context: TemplateContext) => Files> = {
  bukkit,
  fabric,
  neoforge: forge,
  forge,
  sponge,
  velocity,
  bungee,
  datapack,
  minestom,
  cuberite,
  geyser,
  pocketmine,
  nukkit,
};

export type TemplateOptions = { author?: string; pkg?: string };

/** Startfähiges Grundgerüst für eine Plattform und Version. */
export function createFiles(
  name: string,
  sw: SoftwareId,
  ver: string,
  options: TemplateOptions = {},
): Files {
  const software = SOFTWARE[sw];
  const slug = slugOf(name);
  const safe = name.replace(/["\\\n]/g, "");
  const pkg = `${options.pkg || "de.blockforge"}.${slug}`;
  const java = javaFor(sw, ver);
  const files = PLATFORMS[software.family]({
    sw,
    ver,
    slug,
    cls: mainClassOf(name),
    pkg,
    dir: `src/main/java/${pkg.replace(/\./g, "/")}/`,
    res: "src/main/resources/",
    safe,
    author: (options.author || "Unbekannt").replace(/["\\\n]/g, ""),
    java,
    mc26: !software.own && atLeast(ver, "26.1"),
  });
  const build = java
    ? `Java: ${java}\n\n## Bauen\n\n1. JDK ${java} und Gradle installieren\n2. In diesem Ordner \`gradle build\` ausführen\n3. Die JAR liegt danach in \`build/libs\`\n`
    : "";
  files["README.md"] =
    `# ${safe}\n\nPlattform: ${sw} ${ver}\n${build}\nErstellt mit BlockForge AI. Kein offizielles Minecraft-Produkt.\n`;
  return files;
}

/**
 * Inhalt aller Dateien, die Gradle beim Bauen ausführt. Dient als Fingerabdruck für die
 * Vertrauensfrage. Groß-/Kleinschreibung ist unter Windows egal.
 */
export const buildScripts = (files: Files) =>
  Object.keys(files)
    .filter((n) => /\.(gradle|kts|dcl)$|gradle\.properties$|(^|\/)(buildSrc|gradle)\//i.test(n))
    .sort()
    .map((n) => `${n}\n${files[n]}`)
    .join("\n");
