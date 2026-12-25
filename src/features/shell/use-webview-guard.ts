import { useEffect } from "react";
import { inApp } from "@/lib/host";

/** Neu laden, Drucken, Downloads, Speichern unter und Suche des Browsers */
const BROWSER_KEYS = new Set(["r", "p", "j", "u", "f", "g", "o"]);

const isBrowserKey = (event: KeyboardEvent) =>
  event.key === "F5" ||
  event.key === "F3" ||
  ((event.ctrlKey || event.metaKey) && !event.altKey && BROWSER_KEYS.has(event.key.toLowerCase()));

const isEditable = (target: EventTarget | null) =>
  target instanceof Element && target.closest("input, textarea, [contenteditable=true]") !== null;

const isOnSelection = ({ clientX: x, clientY: y }: MouseEvent) => {
  const selection = window.getSelection();
  if (!selection?.toString()) return false;
  return [...selection.getRangeAt(0).getClientRects()].some(
    (box) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom,
  );
};

/** Schaltet Browser-Funktionen ab, die in der App stören oder Eingaben verwerfen würden. */
export function useWebviewGuard() {
  useEffect(() => {
    // Neben einem Ablagefeld würde das Fenster die Datei sonst selbst öffnen
    const blockFiles = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
    };
    const blockKeys = (event: KeyboardEvent) => {
      if (isBrowserKey(event)) event.preventDefault();
    };
    const blockMenu = (event: MouseEvent) => {
      if (!isEditable(event.target) && !isOnSelection(event)) event.preventDefault();
    };
    const stop = new AbortController();
    const { signal } = stop;
    window.addEventListener("dragover", blockFiles, { signal });
    window.addEventListener("drop", blockFiles, { signal });
    if (inApp && !import.meta.env.DEV) {
      window.addEventListener("keydown", blockKeys, { signal });
      window.addEventListener("contextmenu", blockMenu, { signal });
    }
    return () => stop.abort();
  }, []);
}
