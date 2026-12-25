import { useEffect } from "react";

/** Verhindert, dass das Fenster eine Datei öffnet, die neben einem Ablagefeld landet. */
export function useDropGuard() {
  useEffect(() => {
    const block = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
    };
    window.addEventListener("dragover", block);
    window.addEventListener("drop", block);
    return () => {
      window.removeEventListener("dragover", block);
      window.removeEventListener("drop", block);
    };
  }, []);
}
