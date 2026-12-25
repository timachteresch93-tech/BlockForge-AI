import { useTheme } from "next-themes";
import { useEffect } from "react";
import { useSettings } from "@/stores/settings";

/** Überträgt die Darstellungs-Einstellungen auf das Dokument. */
export function useAppearance() {
  const { setTheme } = useTheme();
  const { theme, accent, scale, motion, contrast } = useSettings();

  useEffect(() => setTheme(theme), [setTheme, theme]);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.accent = accent;
    root.dataset.motion = motion ? "on" : "off";
    root.dataset.contrast = contrast ? "high" : "normal";
    // Alle Maße hängen an rem, dadurch skaliert die ganze Oberfläche
    root.style.fontSize = `${(16 * scale) / 100}px`;
  }, [accent, scale, motion, contrast]);
}
