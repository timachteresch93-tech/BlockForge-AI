import { FEATURES } from "./features";

export const JAVA_WORDS = new Set(
  (
    "abstract assert boolean break byte case catch char class const continue default do double else enum extends " +
    "final finally float for goto if implements import instanceof int interface long native new package private " +
    "protected public return short static strictfp super switch synchronized this throw throws transient try void " +
    "volatile while true false null"
  ).split(" "),
);
/** Klassennamen, die in den Vorlagen schon durch Importe oder java.lang belegt sind */
const TAKEN_CLASSES = new Set(
  (
    "JavaPlugin Plugin PluginBase Mod ModInitializer Extension Logger LoggerFactory LogUtils ProxyServer Inject " +
    "Subscribe Server Listener MinecraftServer Block Pos InstanceContainer Override String Object System"
  ).split(" "),
);

/** Diese Dateinamen sind unter Windows für Geräte reserviert. */
const DEVICE = /^(?:con|prn|aux|nul|com\d|lpt\d)$/i;

const plain = (name: string, drop: RegExp) =>
  name.replace(/ß/g, "ss").normalize("NFD").replace(drop, "");

/** Kleingeschriebene Kennung für Paket, Mod-ID und Rechte. */
export function slugOf(name: string): string {
  const slug = (plain(name.toLowerCase(), /[^a-z0-9]/g) || "projekt").replace(/^(\d)/, "p$1");
  return JAVA_WORDS.has(slug) || DEVICE.test(slug) ? `${slug}projekt` : slug;
}

export function classOf(name: string): string {
  const raw = plain(name, /[^A-Za-z0-9]/g);
  if (DEVICE.test(raw)) return `${raw}Projekt`;
  return /^[A-Za-z]/.test(raw) ? raw.charAt(0).toUpperCase() + raw.slice(1) : `Projekt${raw}`;
}

/** Hauptklasse: darf weder wie ein Baustein noch wie eine importierte Klasse heißen. */
export function mainClassOf(name: string): string {
  const raw = classOf(name);
  const feature = Object.values(FEATURES).some(
    (f) => f.className.toLowerCase() === raw.toLowerCase(),
  );
  if (feature) return `${raw}Plugin`;
  return TAKEN_CLASSES.has(raw) ? `${raw}Projekt` : raw;
}
