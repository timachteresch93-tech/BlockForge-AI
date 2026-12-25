import { useHotkeys } from "@tanstack/react-hotkeys";
import { useNavigate } from "@tanstack/react-router";
import { useCurrentDialog } from "@/stores/dialogs";
import { buildCurrentProject } from "@/stores/flows/build";
import { saveSnapshot } from "@/stores/flows/project";
import { getCurrentProject } from "@/stores/projects";
import { isRunning, stopRun } from "@/stores/run";

/** Tastenkürzel, wie sie in den Einstellungen stehen. */
export const SHORTCUTS = [
  { label: "Nachricht senden", keys: ["Enter"] },
  { label: "Neue Zeile", keys: ["Umschalt", "Enter"] },
  { label: "Projekt bauen", keys: ["Strg", "B"] },
  { label: "Stand speichern", keys: ["Strg", "S"] },
  { label: "Suchen", keys: ["Strg", "K"] },
  { label: "Einstellungen", keys: ["Strg", ","] },
  { label: "KI stoppen", keys: ["Strg", "."] },
  { label: "Bild einfügen", keys: ["Strg", "V"] },
  { label: "Editor verlassen", keys: ["Esc"] },
];

export function useAppHotkeys(toggleSearch: () => void) {
  const navigate = useNavigate();
  const asking = useCurrentDialog() !== null;
  useHotkeys(
    [
      { hotkey: "Mod+K", callback: toggleSearch },
      { hotkey: "Mod+S", callback: () => void saveSnapshot() },
      {
        hotkey: "Mod+B",
        callback: () => {
          if (isRunning() || !getCurrentProject()) return;
          void navigate({ to: "/workspace" });
          void buildCurrentProject();
        },
      },
      { hotkey: "Mod+,", callback: () => void navigate({ to: "/settings" }) },
      { hotkey: "Mod+.", callback: () => void stopRun() },
    ],
    { preventDefault: true, ignoreInputs: false, enabled: !asking },
  );
}
