import type { SoftwareId } from "../software";

/** Alles, was die Plattform-Vorlagen über das neue Projekt wissen müssen. */
export type TemplateContext = {
  sw: SoftwareId;
  ver: string;
  slug: string;
  cls: string;
  pkg: string;
  /** Ordner der Hauptklasse und der Ressourcen, jeweils mit „/“ am Ende */
  dir: string;
  res: string;
  /** Anzeigename ohne Zeichen, die Code oder YAML zerstören */
  safe: string;
  author: string;
  java: number | null;
  /** Minecraft 26.1 oder neuer, ab da ohne Obfuskation */
  mc26: boolean;
};
