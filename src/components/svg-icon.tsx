import { cn } from "@/lib/utils";

/** Rendert ein thesvg-Logo. Schwarze oder weiße Flächen übernehmen die Textfarbe. */
export function SvgIcon({ svg, className }: { svg: string; className?: string }) {
  const themed = svg.replace(/fill="#(?:0{3}|0{6}|f{3}|f{6})"/gi, 'fill="currentColor"');
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-4 shrink-0 items-center justify-center fill-current [&_svg]:size-full",
        className,
      )}
      // biome-ignore lint/security/noDangerouslySetInnerHtml: feste SVGs aus dem thesvg-Paket, keine Nutzereingaben
      dangerouslySetInnerHTML={{ __html: themed }}
    />
  );
}
