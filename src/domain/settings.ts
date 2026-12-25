import { CLAUDE_IDS, DEFAULT_CLAUDE_MODEL } from "./claude-models";
import { DEFAULT_MODEL } from "./models";
import { isSoftware, pickVersion, type SoftwareId } from "./software";
import { JAVA_WORDS } from "./templates/names";

export type Theme = "dark" | "light" | "system";
export type Accent = "smaragd" | "blau" | "lila" | "orange";
export type Profile = "sparsam" | "ausgewogen" | "stark";
export type LegalData = {
  name: string;
  adresse: string;
  email: string;
  telefon: string;
  ustid: string;
};
export type Settings = {
  start: "home" | "workspace";
  confirmDelete: boolean;
  toastSec: number;
  autosave: boolean;
  theme: Theme;
  accent: Accent;
  scale: number;
  motion: boolean;
  contrast: boolean;
  chatFont: number;
  edFont: number;
  tab: number;
  wrap: boolean;
  lineNumbers: boolean;
  highlight: boolean;
  /** demo: ohne KI, nur feste Vorlagen */
  aiMode: "ollama" | "demo";
  /** eigen: eingebaute KI, extern: selbst betriebenes Ollama, claude-api: AI SDK mit API-Schlüssel, claude-cli: installiertes Claude Code */
  engine: "eigen" | "extern" | "claude-api" | "claude-cli";
  claudeModel: string;
  /** ask: vor Befehlen und Zugriffen außerhalb des Projekts fragen, full: nie fragen */
  agentAccess: "ask" | "full";
  /** Höchstens so viele Dollar je Aufgabe, nur mit API-Schlüssel */
  claudeBudget: number;
  /** Der Nutzer weiß, dass Daten an Anthropic gehen, und ist volljährig */
  claudeConsent: boolean;
  url: string;
  model: string;
  /** Modell, dessen Einrichtung angefangen, aber nicht fertig ist. Sonst leer. */
  setupModel: string;
  profile: Profile;
  temp: number;
  selfReview: boolean;
  maxFix: number;
  instructions: string;
  author: string;
  pkg: string;
  defSw: SoftwareId;
  defVer: string;
  autoFix: boolean;
  autoSnap: boolean;
  maxSnap: number;
  srvPort: number;
  srvRam: number;
  srvOnline: boolean;
  srvFlat: boolean;
  mcName: string;
  eula: boolean;
  /** Format der gespeicherten Daten */
  v: number;
  saveChat: boolean;
  saveThumbs: boolean;
  voice: boolean;
  legal: LegalData;
};

export const DEFAULT_SETTINGS: Settings = {
  start: "home",
  confirmDelete: true,
  toastSec: 3,
  autosave: true,
  theme: "dark",
  accent: "smaragd",
  scale: 100,
  motion: true,
  contrast: false,
  chatFont: 14,
  edFont: 13,
  tab: 4,
  wrap: false,
  lineNumbers: true,
  highlight: true,
  aiMode: "ollama",
  engine: "eigen",
  claudeModel: DEFAULT_CLAUDE_MODEL,
  agentAccess: "ask",
  claudeBudget: 2,
  claudeConsent: false,
  url: "http://127.0.0.1:11434",
  model: DEFAULT_MODEL,
  setupModel: "",
  profile: "ausgewogen",
  temp: 0.2,
  selfReview: true,
  maxFix: 3,
  instructions: "",
  author: "",
  pkg: "de.blockforge",
  defSw: "Paper",
  defVer: "26.3",
  autoFix: true,
  autoSnap: true,
  maxSnap: 20,
  srvPort: 25565,
  srvRam: 2,
  srvOnline: true,
  srvFlat: true,
  mcName: "",
  eula: false,
  v: 4,
  saveChat: true,
  saveThumbs: true,
  voice: false,
  legal: { name: "", adresse: "", email: "", telefon: "", ustid: "" },
};

/** Erlaubte Zahlenbereiche. Setter runden und begrenzen darauf. */
export const NUMBER_RANGES = {
  toastSec: [1, 10],
  scale: [90, 125],
  chatFont: [13, 18],
  edFont: [10, 24],
  tab: [2, 8],
  temp: [0, 1],
  maxFix: [0, 5],
  claudeBudget: [1, 50],
  maxSnap: [5, 50],
  srvPort: [1024, 65535],
  srvRam: [1, 32],
  v: [4, 4],
} as const satisfies Partial<Record<keyof Settings, readonly [number, number]>>;

const CHOICES: Partial<Record<keyof Settings, readonly string[]>> = {
  start: ["home", "workspace"],
  theme: ["dark", "light", "system"],
  accent: ["smaragd", "blau", "lila", "orange"],
  aiMode: ["ollama", "demo"],
  engine: ["eigen", "extern", "claude-api", "claude-cli"],
  claudeModel: CLAUDE_IDS,
  agentAccess: ["ask", "full"],
  profile: ["sparsam", "ausgewogen", "stark"],
};
export const isPackageName = (value: string) =>
  /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/.test(value) &&
  !value.split(".").some((part) => JAVA_WORDS.has(part));

/** Nur Adressen auf diesem PC, damit Projektdaten ihn nicht verlassen. */
export function isLocalUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
  } catch {
    return false;
  }
}

const isRanged = (key: keyof Settings): key is keyof typeof NUMBER_RANGES => key in NUMBER_RANGES;

export type SettingResult<K extends keyof Settings> =
  { ok: true; value: Settings[K] } | { ok: false; error: string };

/** Prüft einen einzelnen Wert. Zahlen werden gerundet und begrenzt, Texte gekürzt. */
export function checkSetting<K extends keyof Settings>(key: K, input: unknown): SettingResult<K> {
  const fail = (error = "Ungültiger Wert"): SettingResult<K> => ({ ok: false, error });
  // Der Typ von `value` ist nach der Prüfung unten durch DEFAULT_SETTINGS[key] gesichert
  const pass = (value: unknown): SettingResult<K> => ({ ok: true, value: value as Settings[K] });

  if (key === "legal") return pass(cleanLegal(input));
  if (typeof input !== typeof DEFAULT_SETTINGS[key]) return fail();
  if (typeof input === "number") {
    if (!Number.isFinite(input)) return fail("Bitte gib eine Zahl ein");
    const [min, max] = isRanged(key) ? NUMBER_RANGES[key] : [input, input];
    return pass(Math.min(max, Math.max(min, key === "temp" ? input : Math.round(input))));
  }
  if (typeof input !== "string") return pass(input);

  const text = input.trim().slice(0, key === "instructions" ? 2000 : 120);
  if (CHOICES[key] && !CHOICES[key].includes(text)) return fail();
  if (key === "defSw" && !isSoftware(text)) return fail();
  if (key === "pkg" && !isPackageName(text)) return fail("Ungültiges Paket. Beispiel: de.meinname");
  if (key === "url" && !isLocalUrl(text))
    return fail("Nur http://localhost oder http://127.0.0.1 ist erlaubt");
  if (key === "mcName" && text && !/^\w{3,16}$/.test(text))
    return fail("Das ist kein gültiger Minecraft-Name");
  return pass(text);
}

function cleanLegal(input: unknown): LegalData {
  const source: object = typeof input === "object" && input ? input : {};
  const legal = { ...DEFAULT_SETTINGS.legal };
  for (const key of Object.keys(legal) as (keyof LegalData)[]) {
    const value: unknown = Reflect.get(source, key);
    if (typeof value === "string") legal[key] = value.trim().slice(0, 160);
  }
  return legal;
}

/** Die Standard-Version muss zur Standard-Software passen. */
export const withValidVersion = (settings: Settings): Settings => ({
  ...settings,
  defVer: pickVersion(settings.defSw, settings.defVer),
});

function copySetting<K extends keyof Settings>(target: Settings, key: K, input: unknown) {
  const result = checkSetting(key, input);
  if (result.ok) target[key] = result.value;
}

/** Übernimmt gültige Werte aus gespeicherten Daten, alles andere bekommt den Standard. */
export function normalizeSettings(input: unknown): Settings {
  const settings: Settings = { ...DEFAULT_SETTINGS, legal: { ...DEFAULT_SETTINGS.legal } };
  if (typeof input !== "object" || !input) return settings;
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[])
    if (Object.hasOwn(input, key)) copySetting(settings, key, Reflect.get(input, key));

  // Daten aus Versionen vor 0.4: eingebaute KI statt Demo-Modus
  if (!("v" in input && input.v)) {
    if (settings.aiMode === "ollama" && "aiMode" in input) settings.engine = "extern";
    else {
      settings.aiMode = "ollama";
      settings.model = DEFAULT_SETTINGS.model;
      settings.url = DEFAULT_SETTINGS.url;
    }
    if (settings.srvRam === 4) settings.srvRam = 2;
    settings.eula = false;
  }
  return withValidVersion(settings);
}
