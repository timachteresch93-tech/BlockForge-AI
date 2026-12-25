import type { ServerKind } from "@/lib/host";
import type { Settings } from "./settings";
import { FORGE, javaFor, minecraftJava, NEOFORGE, SOFTWARE, type SoftwareId } from "./software";

export type ServerPlan =
  | {
      ok: true;
      kind: ServerKind;
      ver: string;
      loader: string;
      java: number;
      name: string;
      /** Benötigter Mod-Loader im Spiel, leer wenn keiner nötig ist */
      mod: string;
      note: string;
    }
  | { ok: false; error: string };

/** Welcher Testserver passt zu diesem Projekt? */
export function serverPlan({ sw, ver }: { sw: SoftwareId; ver: string }): ServerPlan {
  const software = SOFTWARE[sw];
  const base = {
    ok: true,
    ver,
    loader: "",
    java: javaFor(sw, ver) ?? minecraftJava(ver),
    mod: "",
    note: "",
  } as const;

  switch (software.family) {
    case "bukkit":
      if (software.own) break;
      if (sw === "Folia") return { ...base, kind: "folia", name: `Folia ${ver}` };
      if (sw === "Purpur") return { ...base, kind: "purpur", name: `Purpur ${ver}` };
      if (!SOFTWARE.Paper.versions.includes(ver))
        return {
          ok: false,
          error: `Für ${ver} gibt es keinen Paper-Server zum Testen. Lege das Projekt für eine benachbarte Version an.`,
        };
      return {
        ...base,
        kind: "paper",
        name: `Paper ${ver}`,
        note:
          sw === "Paper"
            ? ""
            : `Getestet wird auf Paper ${ver}. Bukkit-Plugins für ${sw} laufen dort normalerweise auch.`,
      };
    case "fabric":
      return {
        ...base,
        kind: "fabric",
        name: `Fabric ${ver}`,
        mod: "Fabric Loader",
        note:
          sw === "Quilt"
            ? "Getestet wird auf einem Fabric-Server. Mods, die nur Quilt kennt, laufen dort nicht."
            : "",
      };
    case "neoforge":
    case "forge": {
      const kind = software.family;
      const loader = (kind === "forge" ? FORGE : NEOFORGE)[ver];
      if (!loader) return { ok: false, error: `Für ${sw} ${ver} ist kein Loader bekannt.` };
      return { ...base, kind, loader, name: `${sw} ${ver}`, mod: `${sw} ${loader}` };
    }
    case "velocity":
      return {
        ...base,
        kind: "velocity",
        name: `Velocity ${ver}`,
        note: "Velocity ist ein Proxy. Du siehst hier, ob dein Plugin lädt. Zum Spielen braucht ein Proxy noch einen Minecraft-Server dahinter.",
      };
    case "datapack":
      return { ...base, kind: "vanilla", name: `Minecraft ${ver}` };
  }
  return {
    ok: false,
    error: `Für ${sw} gibt es in der App noch keinen Testserver. Das Projekt kannst du trotzdem bauen und auf deinem eigenen Server testen.`,
  };
}

/** Server mit server.properties und einer server.jar zum Starten */
const CLASSIC = ["bukkit", "fabric", "forge", "neoforge", "sponge", "datapack"];
export const usesServerProperties = (sw: SoftwareId) => CLASSIC.includes(SOFTWARE[sw].family);

export const serverAddress = (port: number) => (port === 25565 ? "localhost" : `localhost:${port}`);

export const serverProperties = ({ srvPort, srvOnline }: Pick<Settings, "srvPort" | "srvOnline">) =>
  `# Erstellt mit BlockForge AI\nserver-port=${srvPort}\nserver-ip=127.0.0.1\nonline-mode=${srvOnline}\nmotd=BlockForge Testserver\nmax-players=5\n`;

export const startBat = (ram: number) =>
  `@echo off\r\nrem Lege die Server-Datei als server.jar in diesen Ordner.\r\nrem Die Minecraft-EULA musst du selbst lesen und in eula.txt akzeptieren.\r\njava -Xms1G -Xmx${ram}G -jar server.jar nogui\r\npause\r\n`;
