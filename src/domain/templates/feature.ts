import type { FeatureId } from "./features";

export type FeatureCommand = { description: string; op?: boolean };
/** Baustein für Bukkit-Plugins (Paper, Spigot, Folia, Hybride). */
export type Feature = {
  label: string;
  /** Erkennt den Baustein in einem Freitext */
  pattern: RegExp;
  className: string;
  commands: Record<string, FeatureCommand>;
  /** Abschnitt für die config.yml */
  config: string;
  listener?: boolean;
  /** Konstruktorargumente, sonst automatisch ermittelt */
  constructorArgs?: string;
  needs?: FeatureId[];
  code: (pkg: string, teleport: string) => string;
};

export const FEATURE_MARK = "// BlockForge: neue Module werden hier eingefügt";
