import type { Settings } from "./settings";
import { MC, pickVersion, SOFTWARE, SOFTWARE_IDS, type SoftwareId } from "./software";
import { classOf, FEATURE_IDS, FEATURES, type FeatureId } from "./templates";

/** Namen, die auch normale Wörter sind, zählen nur mit „für“ davor oder einer Version dahinter. */
const EVERYDAY_WORDS: SoftwareId[] = ["Banner", "Leaf", "Magma", "Cardboard", "Gale"];

function softwarePattern(sw: SoftwareId): RegExp {
  if (sw === "Vanilla") return /\bvanilla\b|\bdata[ -]?packs?\b/i;
  if (sw === "PocketMine-MP") return /\bpocketmine\b/i;
  if (EVERYDAY_WORDS.includes(sw))
    return new RegExp(`\\b(?:für|auf|for|mit)\\s+${sw}\\b|\\b${sw}\\s+\\d`, "i");
  return new RegExp(`\\b${sw}\\b`, "i");
}

/** Zuerst genannte Software im Text. */
function findSoftware(text: string): SoftwareId | null {
  let best: { sw: SoftwareId; index: number } | null = null;
  for (const sw of SOFTWARE_IDS) {
    const index = text.search(softwarePattern(sw));
    if (index >= 0 && (!best || index < best.index)) best = { sw, index };
  }
  return best?.sw ?? null;
}

const findVersion = (text: string, versions: readonly string[]) =>
  [...versions]
    .sort((a, b) => b.length - a.length)
    .find((v) => new RegExp(`(^|[^\\d.])${v.replace(/\./g, "\\.")}(?!\\d|\\.\\d)`).test(text));

const KNOWN_COMMANDS = new Set(FEATURE_IDS.flatMap((id) => Object.keys(FEATURES[id].commands)));

/** Befehle dürfen in Minecraft keine Umlaute enthalten. */
const UMLAUTS: Record<string, string> = { ä: "ae", ö: "oe", ü: "ue", ß: "ss" };

/** Bausteine und freie Befehle, die sich ohne KI aus einem Text erkennen lassen. */
export function findWishes(text: string): { features: FeatureId[]; commands: string[] } {
  const named = [
    ...text.matchAll(/(?:^|[\s(„"'`])\/([a-zäöü][a-z0-9_äöüß]{1,20})(?![\wäöüß])/gi),
  ].map((m) => (m[1] ?? "").toLowerCase().replace(/[äöüß]/g, (c) => UMLAUTS[c] ?? c));
  return {
    features: FEATURE_IDS.filter((id) => FEATURES[id].pattern.test(text)),
    commands: [...new Set(named)].filter((command) => !KNOWN_COMMANDS.has(command)),
  };
}

export type HomeIntent = {
  name: string;
  sw: SoftwareId;
  ver: string;
  /** Hinweis, wenn die gewünschte Version nicht verfügbar ist */
  notice: string | null;
};

/** Leitet aus einer frei formulierten Idee Projektname, Software und Version ab. */
export function parseIdea(
  text: string,
  { defSw, defVer }: Pick<Settings, "defSw" | "defVer">,
): HomeIntent {
  const sw = findSoftware(text) ?? defSw;
  const { own, versions } = SOFTWARE[sw];
  const wanted = findVersion(text, own ? versions : MC);
  const ver = pickVersion(sw, wanted && versions.includes(wanted) ? wanted : defVer);
  const { features, commands } = findWishes(text);
  const [feature] = features;
  const [command] = commands;
  return {
    name: feature ? FEATURES[feature].label : command ? classOf(command) : "MeinProjekt",
    sw,
    ver,
    notice:
      wanted && wanted !== ver ? `${sw} gibt es nicht für ${wanted}. Ich nehme ${ver}.` : null,
  };
}
