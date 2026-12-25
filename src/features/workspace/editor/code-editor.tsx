import { useEffect, useRef } from "react";
import { createEditor } from "./create-editor";

/** Zeigt immer die geöffnete Datei des Projekts. Der Dateiwechsel läuft über den Store. */
export function CodeEditor({ projectId }: { projectId: string }) {
  const parent = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (parent.current) return createEditor(parent.current, projectId);
  }, [projectId]);
  return <div ref={parent} className="h-full min-h-0 overflow-hidden" />;
}
