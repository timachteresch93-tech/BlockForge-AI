import { LEGAL_TEXTS } from "./legal-texts";
import type { LegalData } from "./settings";

export type LegalId = keyof typeof LEGAL_TEXTS;
export const LEGAL_IDS = Object.keys(LEGAL_TEXTS) as LegalId[];
export const legalTitle = (id: LegalId) => LEGAL_TEXTS[id].title;

/** missing: Anbieterdaten fehlen noch, `text` enthält dann den Platzhalter */
export type LegalPart = { text: string; missing: boolean };
export type LegalBlock = { type: "heading" | "item" | "text"; parts: LegalPart[] };

const MISSING: Record<keyof LegalData, string> = {
  name: "Name fehlt",
  adresse: "Anschrift fehlt",
  email: "E-Mail fehlt",
  telefon: "Kontaktweg fehlt",
  ustid: "nicht angegeben",
};
const isField = (key: string): key is keyof LegalData => key in MISSING;

function fillIn(line: string, provider: LegalData): LegalPart[] {
  // Ungerade Stellen sind Feldnamen
  return line
    .split(/\[\[(\w+)\]\]/)
    .map((part, i): LegalPart => {
      if (i % 2 === 0 || !isField(part)) return { text: part, missing: false };
      return provider[part]
        ? { text: provider[part], missing: false }
        : { text: MISSING[part], missing: true };
    })
    .filter((part) => part.text);
}

export function legalBlocks(id: LegalId, provider: LegalData): LegalBlock[] {
  return LEGAL_TEXTS[id].body
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => {
      if (line.startsWith("## "))
        return { type: "heading", parts: fillIn(line.slice(3), provider) };
      if (line.startsWith("- ")) return { type: "item", parts: fillIn(line.slice(2), provider) };
      return { type: "text", parts: fillIn(line, provider) };
    });
}

/** Reiner Text zum Kopieren und Speichern. */
export function legalText(id: LegalId, provider: LegalData): string {
  const body = legalBlocks(id, provider).map(({ type, parts }) => {
    const line = parts.map((p) => (p.missing ? `[${p.text}]` : p.text)).join("");
    return type === "heading" ? `\n${line}` : type === "item" ? `- ${line}` : line;
  });
  return `${legalTitle(id)}\n(Entwurf, vor Verwendung anwaltlich prüfen lassen)\n${body.join("\n")}\n`;
}
