import ollama from "thesvg/ollama";
import qwen from "thesvg/qwen";
import mimo from "thesvg/xiaomi-mimo";
import { SvgIcon } from "@/components/svg-icon";

/** Einfarbige Fassungen, damit die Logos hell und dunkel lesbar sind. */
const LOGOS: [RegExp, string][] = [
  [/^mimo/, mimo.svg],
  [/^qwen/, qwen.variants.light],
];

export function ModelLogo({ model, className }: { model: string; className?: string }) {
  const svg = LOGOS.find(([pattern]) => pattern.test(model))?.[1] ?? ollama.variants.mono;
  return <SvgIcon svg={svg} className={className} />;
}
