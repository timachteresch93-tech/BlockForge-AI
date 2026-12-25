import { useEffect, useState } from "react";
import { attachFiles } from "@/stores/composer";

/** Nimmt Dateien per Ziehen und Strg+V an, egal wo im Arbeitsbereich. true = es wird gezogen. */
export function useFileDrop(projectId: string): boolean {
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    // enter und leave kommen für jedes Element unter dem Zeiger, daher zählen
    let depth = 0;
    const update = (next: number) => {
      depth = Math.max(0, next);
      setDragging(depth > 0);
    };
    const withFiles = (action: (event: DragEvent) => void) => (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes("Files")) return;
      // Sonst öffnet das Fenster die abgelegte Datei
      event.preventDefault();
      action(event);
    };
    const onEnter = withFiles(() => update(depth + 1));
    const onLeave = withFiles(() => update(depth - 1));
    const onOver = withFiles(() => {});
    const onDrop = withFiles((event) => {
      update(0);
      void attachFiles(projectId, [...(event.dataTransfer?.files ?? [])]);
    });
    const onPaste = (event: ClipboardEvent) => {
      const files = [...(event.clipboardData?.files ?? [])];
      if (!files.length) return;
      event.preventDefault();
      void attachFiles(projectId, files);
    };
    document.addEventListener("dragenter", onEnter);
    document.addEventListener("dragleave", onLeave);
    document.addEventListener("dragover", onOver);
    document.addEventListener("drop", onDrop);
    document.addEventListener("paste", onPaste);
    return () => {
      document.removeEventListener("dragenter", onEnter);
      document.removeEventListener("dragleave", onLeave);
      document.removeEventListener("dragover", onOver);
      document.removeEventListener("drop", onDrop);
      document.removeEventListener("paste", onPaste);
    };
  }, [projectId]);

  return dragging;
}
