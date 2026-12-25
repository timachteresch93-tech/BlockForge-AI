import { GIB } from "./format";

export type ModelInfo = {
  id: string;
  name: string;
  tag: string;
  /** Größe des Downloads in GB */
  gb: number;
  /** Benötigter Grafikspeicher in GB */
  vram: number;
  description: string;
  license: string;
};

export const MODELS: ModelInfo[] = [
  {
    id: "mimo-v2.6:9b-q4_K_M",
    name: "MiMo 9B",
    tag: "Gründlich",
    gb: 6.6,
    vram: 7.5,
    description: "Für Grafikkarten mit 8 GB Speicher oder mehr. Versteht auch Bilder.",
    license: "MIT",
  },
  {
    id: "qwen3.5:9b-q4_K_M",
    name: "Qwen 9B",
    tag: "Alternative",
    gb: 6.6,
    vram: 7.5,
    description: "Etwa gleich groß wie MiMo, andere Stärken. Versteht auch Bilder.",
    license: "Apache 2.0",
  },
  {
    id: "qwen3.5:4b-q4_K_M",
    name: "Qwen 4B",
    tag: "Schnell",
    gb: 3.3,
    vram: 3.5,
    description: "Für Grafikkarten ab 4 GB. Schneller, macht aber mehr Fehler.",
    license: "Apache 2.0",
  },
  {
    id: "qwen3.5:2b-q4_K_M",
    name: "Qwen 2B",
    tag: "Klein",
    gb: 1.9,
    vram: 0,
    description: "Für schwache PCs. Nur für einfache Aufgaben geeignet.",
    license: "Apache 2.0",
  },
];
export const DEFAULT_MODEL = "mimo-v2.6:9b-q4_K_M";
/** Download des KI-Programms in GB */
export const ENGINE_GB = 2.1;
/** Platz, den das KI-Programm samt Entpacken braucht */
const ENGINE_DISK_GB = 9;

export const findModel = (id: string) => MODELS.find((m) => m.id === id);
export const modelName = (id: string) => findModel(id)?.name ?? id;

/** Größtes Modell, das in den Grafikspeicher (Bytes) passt. */
export const recommendedModel = (vram: number): ModelInfo | undefined =>
  MODELS.find((m) => vram / GIB >= m.vram);

export function neededDiskGb(id: string, downloaded: boolean, installEngine: boolean): number {
  const model = downloaded ? 0 : (findModel(id)?.gb ?? 0);
  return model + (installEngine ? ENGINE_DISK_GB : 0) + 1;
}
