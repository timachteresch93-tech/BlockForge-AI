import { useEffect } from "react";
import { useSettings } from "@/stores/settings";

/** Überträgt die Darstellungs-Einstellungen auf das Dokument. */
export function useAppearance() {
  const { theme, accent, scale, motion, contrast } = useSettings();

  useEffect(() => {
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && system.matches);
      document.documentElement.classList.toggle("dark", dark);
      document.documentElement.style.colorScheme = dark ? "dark" : "light";
    };
    apply();
    system.addEventListener("change", apply);
    return () => system.removeEventListener("change", apply);
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.accent = accent;
    root.dataset.motion = motion ? "on" : "off";
    root.dataset.contrast = contrast ? "high" : "normal";
    // Alle Maße hängen an rem, dadurch skaliert die ganze Oberfläche
    root.style.fontSize = `${(16 * scale) / 100}px`;
  }, [accent, scale, motion, contrast]);
}
