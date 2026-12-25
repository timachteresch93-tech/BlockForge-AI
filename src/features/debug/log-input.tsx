import { useNavigate } from "@tanstack/react-router";
import { FileText, Upload, X } from "lucide-react";
import { type DragEvent, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { attachFiles } from "@/stores/composer";
import { setDebugLog, useDebug } from "@/stores/debug";
import { readLogFiles } from "./read-log-files";

const isImage = (file: File) => file.type.startsWith("image/");
const hasFiles = (event: DragEvent) => event.dataTransfer.types.includes("Files");

export function LogInput({ projectId }: { projectId: string }) {
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const log = useDebug((s) => s.log);

  const addFiles = async (files: File[]) => {
    const { text, problems } = await readLogFiles(files.filter((file) => !isImage(file)));
    for (const problem of problems) toast.error(problem);
    const current = useDebug.getState().log;
    if (text) setDebugLog(current ? `${current}\n${text}` : text);
    const images = files.filter(isImage);
    if (!images.length) return;
    await attachFiles(projectId, images);
    toast.info("Der Screenshot liegt im Chat bereit. Ansehen kann ihn die KI.");
    await navigate({ to: "/workspace" });
  };

  const drop = (event: DragEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.stopPropagation();
    setDragging(false);
    void addFiles([...event.dataTransfer.files]);
  };

  return (
    <Card
      className={cn("gap-4 px-5 py-5 transition-shadow", dragging && "ring-2 ring-primary")}
      onDragOver={(event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={drop}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-medium">Fehler-Log</h2>
          <p className="text-muted-foreground">
            Füge den Text ein oder ziehe eine Datei hierher. Die Auswertung startet von selbst.
          </p>
        </div>
        <div className="flex gap-2">
          {log && (
            <Button variant="ghost" onClick={() => setDebugLog("")}>
              <X />
              Leeren
            </Button>
          )}
          <Button variant="outline" onClick={() => input.current?.click()}>
            <Upload />
            Datei oder Screenshot
          </Button>
        </div>
      </div>
      <input
        ref={input}
        type="file"
        multiple
        aria-label="Log oder Screenshot"
        className="hidden"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          void addFiles(files);
        }}
      />
      <div className="relative">
        <Textarea
          value={log}
          aria-label="Fehler-Log"
          spellCheck={false}
          placeholder="Zum Beispiel den Inhalt von logs/latest.log"
          className="field-sizing-fixed h-52 resize-y font-mono text-xs! leading-5"
          onChange={(event) => setDebugLog(event.target.value)}
          onPaste={(event) => {
            const images = [...event.clipboardData.files].filter(isImage);
            if (!images.length) return;
            event.preventDefault();
            void addFiles(images);
          }}
        />
        {dragging && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 rounded-md bg-card/90 font-medium text-primary">
            <FileText className="size-5" />
            Loslassen zum Hinzufügen
          </div>
        )}
      </div>
    </Card>
  );
}
