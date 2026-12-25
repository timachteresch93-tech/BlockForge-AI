/**
 * Versionen und Server-Software. Quellen: offizielle APIs von Mojang, PaperMC, Purpur,
 * SpigotMC, Fabric, Quilt, Forge, NeoForge, Minestom, PocketMine und PowerNukkitX.
 */
export const DATA_DATE = "25.12.2026";

export const MC: readonly string[] = [
  "26.4.1",
  "26.4",
  "26.3",
  "26.2",
  "26.1.2",
  "26.1.1",
  "26.1",
  "1.21.11",
  "1.21.10",
  "1.21.9",
  "1.21.8",
  "1.21.7",
  "1.21.6",
  "1.21.5",
  "1.21.4",
  "1.21.3",
  "1.21.2",
  "1.21.1",
  "1.21",
  "1.20.6",
  "1.20.5",
  "1.20.4",
  "1.20.3",
  "1.20.2",
  "1.20.1",
  "1.20",
  "1.19.4",
  "1.19.3",
  "1.19.2",
  "1.19.1",
  "1.19",
  "1.18.2",
  "1.18.1",
];

export type Family =
  | "bukkit"
  | "fabric"
  | "neoforge"
  | "forge"
  | "sponge"
  | "velocity"
  | "bungee"
  | "datapack"
  | "minestom"
  | "cuberite"
  | "geyser"
  | "pocketmine"
  | "nukkit";
export type Output = "JAR" | "SERVER" | "ZIP" | "PHAR" | "LUA";
export type Software = {
  group: string;
  family: Family;
  output: Output;
  /** Auswählbare Versionen */
  versions: readonly string[];
  /** Eigene Versionsnummern statt Minecraft-Versionen */
  own?: boolean;
  /** Unterstützung nicht offiziell geprüft */
  open?: boolean;
  note?: string;
};

export function compareVersions(a: string, b: string): number {
  const x = a.split(".").map(Number);
  const y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const difference = (x[i] || 0) - (y[i] || 0);
    if (difference) return difference;
  }
  return 0;
}
export const atLeast = (version: string, min: string) => compareVersions(version, min) >= 0;
const without = (...versions: string[]) => MC.filter((v) => !versions.includes(v));

export const NEOFORGE: Partial<Record<string, string>> = {
  "1.20.2": "20.2.93",
  "1.20.3": "20.3.8-beta",
  "1.20.4": "20.4.253",
  "1.20.5": "20.5.21-beta",
  "1.20.6": "20.6.144",
  "1.21": "21.0.167",
  "1.21.1": "21.1.268",
  "1.21.2": "21.2.1-beta",
  "1.21.3": "21.3.100",
  "1.21.4": "21.4.161",
  "1.21.5": "21.5.101",
  "1.21.6": "21.6.20-beta",
  "1.21.7": "21.7.25-beta",
  "1.21.8": "21.8.57",
  "1.21.9": "21.9.16-beta",
  "1.21.10": "21.10.64",
  "1.21.11": "21.11.48",
  "26.1": "26.1.0.19-beta",
  "26.1.1": "26.1.1.15-beta",
  "26.1.2": "26.1.2.130",
  "26.2": "26.2.0.95",
  "26.3": "26.3.0.119",
  "26.4": "26.4.0.34-beta",
  "26.4.1": "26.4.1.5-beta",
};
export const FORGE: Partial<Record<string, string>> = {
  "1.18.1": "39.1.2",
  "1.18.2": "40.3.12",
  "1.19": "41.1.0",
  "1.19.1": "42.0.9",
  "1.19.2": "43.5.2",
  "1.19.3": "44.1.23",
  "1.19.4": "45.4.5",
  "1.20": "46.0.14",
  "1.20.1": "47.4.32",
  "1.20.2": "48.1.0",
  "1.20.3": "49.0.2",
  "1.20.4": "49.2.13",
  "1.20.6": "50.2.17",
  "1.21": "51.0.33",
  "1.21.1": "52.1.22",
  "1.21.3": "53.1.16",
  "1.21.4": "54.1.22",
  "1.21.5": "55.1.18",
  "1.21.6": "56.0.9",
  "1.21.7": "57.0.3",
  "1.21.8": "58.1.26",
  "1.21.9": "59.0.5",
  "1.21.10": "60.1.18",
  "1.21.11": "61.2.6",
  "26.1": "62.0.9",
  "26.1.1": "63.0.2",
  "26.1.2": "64.1.8",
  "26.2": "65.1.10",
  "26.3": "66.1.13",
  "26.4": "67.0.8",
  "26.4.1": "68.0.2",
};
export const MINESTOM: Partial<Record<string, string>> = {
  "26.4.1": "2026.12.17a-26.4.1",
  "26.4": "2026.12.14a-26.4",
  "26.3": "2026.12.07b-26.3",
  "26.2": "2026.12.05a-26.2",
};
/** Datapack-Formate je Minecraft-Version */
export const PACK_FORMAT: Partial<Record<string, string>> = {
  "26.4.1": "129.0",
  "26.4": "129.0",
  "26.3": "121.0",
  "26.2": "107.1",
  "26.1.2": "101.1",
  "26.1.1": "101.1",
  "26.1": "101.1",
  "1.21.11": "94.1",
  "1.21.10": "88.0",
  "1.21.9": "88.0",
  "1.21.8": "81",
  "1.21.7": "81",
  "1.21.6": "80",
  "1.21.5": "71",
  "1.21.4": "61",
  "1.21.3": "57",
  "1.21.2": "57",
  "1.21.1": "48",
  "1.21": "48",
  "1.20.6": "41",
  "1.20.5": "41",
  "1.20.4": "26",
  "1.20.3": "26",
  "1.20.2": "18",
  "1.20.1": "15",
  "1.20": "15",
  "1.19.4": "12",
  "1.19.3": "10",
  "1.19.2": "10",
  "1.19.1": "10",
  "1.19": "10",
  "1.18.2": "9",
  "1.18.1": "8",
};

const SOFTWARE_DATA = {
  Paper: {
    group: "Paper & Forks",
    family: "bukkit",
    output: "JAR",
    versions: without("26.1", "1.21.2", "1.20.3"),
  },
  Purpur: {
    group: "Paper & Forks",
    family: "bukkit",
    output: "JAR",
    versions: without("26.1", "26.1.1", "1.21.2", "1.20.5", "1.20.3"),
  },
  Pufferfish: { group: "Paper & Forks", family: "bukkit", output: "JAR", versions: MC, open: true },
  Folia: {
    group: "Paper & Forks",
    family: "bukkit",
    output: "JAR",
    versions: [
      "26.3",
      "26.2",
      "26.1.2",
      "1.21.11",
      "1.21.8",
      "1.21.6",
      "1.21.5",
      "1.21.4",
      "1.20.6",
      "1.20.4",
      "1.20.2",
      "1.20.1",
      "1.19.4",
    ],
  },
  Leaf: { group: "Paper & Forks", family: "bukkit", output: "JAR", versions: MC, open: true },
  Gale: { group: "Paper & Forks", family: "bukkit", output: "JAR", versions: MC, open: true },
  Spigot: { group: "Klassische Plugins", family: "bukkit", output: "JAR", versions: MC },
  CraftBukkit: { group: "Klassische Plugins", family: "bukkit", output: "JAR", versions: MC },
  Bukkit: { group: "Klassische Plugins", family: "bukkit", output: "JAR", versions: MC },
  Glowstone: {
    group: "Klassische Plugins",
    family: "bukkit",
    output: "JAR",
    versions: ["1.12.2"],
    own: true,
    note: "Letztes Release 2021, unterstützt keine Version ab 1.18.",
  },
  Fabric: { group: "Mod-Loader", family: "fabric", output: "JAR", versions: MC },
  NeoForge: {
    group: "Mod-Loader",
    family: "neoforge",
    output: "JAR",
    versions: MC.filter((v) => NEOFORGE[v]),
  },
  Forge: {
    group: "Mod-Loader",
    family: "forge",
    output: "JAR",
    versions: MC.filter((v) => FORGE[v]),
  },
  Quilt: {
    group: "Mod-Loader",
    family: "fabric",
    output: "JAR",
    versions: without("26.4.1", "26.4"),
  },
  SpongeForge: { group: "Mod-Loader", family: "sponge", output: "JAR", versions: MC, open: true },
  SpongeVanilla: { group: "Mod-Loader", family: "sponge", output: "JAR", versions: MC, open: true },
  Arclight: {
    group: "Hybride (Mods + Plugins)",
    family: "bukkit",
    output: "JAR",
    versions: MC,
    open: true,
  },
  Mohist: {
    group: "Hybride (Mods + Plugins)",
    family: "bukkit",
    output: "JAR",
    versions: MC,
    open: true,
  },
  Magma: {
    group: "Hybride (Mods + Plugins)",
    family: "bukkit",
    output: "JAR",
    versions: MC,
    open: true,
  },
  CatServer: {
    group: "Hybride (Mods + Plugins)",
    family: "bukkit",
    output: "JAR",
    versions: ["1.18.2"],
    open: true,
    note: "Letztes Release 2023.",
  },
  Cardboard: {
    group: "Hybride (Mods + Plugins)",
    family: "bukkit",
    output: "JAR",
    versions: MC,
    open: true,
  },
  Banner: {
    group: "Hybride (Mods + Plugins)",
    family: "bukkit",
    output: "JAR",
    versions: MC,
    open: true,
  },
  Velocity: {
    group: "Proxys",
    family: "velocity",
    output: "JAR",
    versions: ["4.4.1", "4.3.1", "4.2.0", "4.1.1", "4.0.0", "3.5.1", "3.4.0"],
    own: true,
  },
  BungeeCord: {
    group: "Proxys",
    family: "bungee",
    output: "JAR",
    versions: ["1.21"],
    own: true,
    note: "API-Stand 1.21, läuft mit aktuellen BungeeCord-Builds.",
  },
  Waterfall: {
    group: "Proxys",
    family: "bungee",
    output: "JAR",
    versions: ["1.21", "1.20", "1.19", "1.18"],
    own: true,
    note: "Wird nicht mehr weiterentwickelt. Velocity ist der Nachfolger.",
  },
  FlameCord: {
    group: "Proxys",
    family: "bungee",
    output: "JAR",
    versions: ["1.21"],
    own: true,
    open: true,
  },
  Vanilla: {
    group: "Sonstige",
    family: "datapack",
    output: "ZIP",
    versions: MC,
    note: "Vanilla lädt keine Plugins. Du erhältst ein Datapack.",
  },
  Minestom: {
    group: "Sonstige",
    family: "minestom",
    output: "SERVER",
    versions: Object.keys(MINESTOM),
    note: "Minestom ist eine Bibliothek. Du erhältst einen eigenen Server als ZIP.",
  },
  Cuberite: {
    group: "Sonstige",
    family: "cuberite",
    output: "LUA",
    versions: ["1.12.2"],
    own: true,
    note: "Cuberite nutzt Lua-Plugins statt JAR-Dateien.",
  },
  Geyser: {
    group: "Bedrock & Crossplay",
    family: "geyser",
    output: "JAR",
    versions: ["2.13.0", "2.12.2", "2.11.3", "2.10.1", "2.9.6"],
    own: true,
    note: "Du erhältst eine Geyser-Erweiterung.",
  },
  "PocketMine-MP": {
    group: "Bedrock & Crossplay",
    family: "pocketmine",
    output: "PHAR",
    versions: ["5.44.3", "5.43.2", "5.42.1", "5.41.1", "5.40.0"],
    own: true,
    note: "PocketMine nutzt PHP-Plugins.",
  },
  PowerNukkitX: {
    group: "Bedrock & Crossplay",
    family: "nukkit",
    output: "JAR",
    versions: ["3.0.8", "3.0.7", "3.0.6", "3.0.5", "2.0.0"],
    own: true,
  },
  Nukkit: {
    group: "Bedrock & Crossplay",
    family: "nukkit",
    output: "JAR",
    versions: ["1.0"],
    own: true,
    open: true,
  },
} satisfies Record<string, Software>;

export type SoftwareId = keyof typeof SOFTWARE_DATA;
export const SOFTWARE: Record<SoftwareId, Software> = SOFTWARE_DATA;
export const SOFTWARE_IDS = Object.keys(SOFTWARE_DATA) as SoftwareId[];
export const isSoftware = (value: unknown): value is SoftwareId =>
  typeof value === "string" && Object.hasOwn(SOFTWARE_DATA, value);

export const GROUPS = [...new Set(SOFTWARE_IDS.map((id) => SOFTWARE[id].group))];
export const OUTPUT_LABEL: Record<Output, string> = {
  JAR: "JAR-Datei",
  SERVER: "Server (ZIP)",
  ZIP: "Datapack (ZIP)",
  PHAR: "PHAR-Datei",
  LUA: "Lua-Plugin",
};
export const BUILD_LABEL: Record<Output, string> = {
  JAR: "JAR bauen",
  SERVER: "Server bauen",
  ZIP: "Datapack bauen",
  PHAR: "PHAR bauen",
  LUA: "Lua-Plugin bauen",
};

/** Benötigte Java-Version oder null, wenn die Plattform kein Java nutzt. */
export function javaFor(sw: SoftwareId, ver: string): number | null {
  const software = SOFTWARE[sw];
  if (["datapack", "pocketmine", "cuberite"].includes(software.family)) return null;
  if (sw === "Velocity") return atLeast(ver, "4.0") ? 25 : atLeast(ver, "3.5") ? 21 : 17;
  if (software.own) return sw === "Glowstone" ? 8 : 21;
  return minecraftJava(ver);
}

export const minecraftJava = (ver: string) =>
  atLeast(ver, "26.1") ? 25 : atLeast(ver, "1.20.5") ? 21 : 17;

/** Wunschversion, sonst die bewährte 26.3, sonst die neueste. */
export function pickVersion(sw: SoftwareId, wanted?: string): string {
  const { versions } = SOFTWARE[sw];
  if (wanted && versions.includes(wanted)) return wanted;
  return versions.includes("26.3") ? "26.3" : (versions[0] ?? "");
}
