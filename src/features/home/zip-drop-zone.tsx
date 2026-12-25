import { FolderArchive } from "lucide-react";
import { type DragEvent, type ReactNode, useState } from "react";
import { toast } from "sonner";
import { useImportProject } from "./use-import-project";

const hasFiles = (event: DragEvent) => event.dataTransfer.types.includes("Files");

/** Nimmt ein ZIP an, das irgendwo auf die Seite gezogen wird. */
export function ZipDropZone({ children }: { children: ReactNode }) {
  const [over, setOver] = useState(false);
  const importProject = useImportProject();

  const drop = (event: DragEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    setOver(false);
    const zip = [...event.dataTransfer.files].find((file) => /\.zip$/i.test(file.name));
    if (zip) void importProject(zip);
    else toast.info("Hier kannst du nur ZIP-Dateien ablegen");
  };

  return (
    <section
      aria-label="Startseite"
      className="relative h-full"
      onDragOver={(event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={(event) => {
        const target = event.relatedTarget;
        if (!(target instanceof Node && event.currentTarget.contains(target))) setOver(false);
      }}
      onDrop={drop}
    >
      {children}
      {over && (
        <div className="pointer-events-none absolute inset-3 z-20 flex animate-in fade-in flex-col items-center justify-center gap-3 rounded-2xl border-2 border-primary border-dashed bg-background/85 backdrop-blur-sm">
          <FolderArchive className="size-10 text-primary" />
          <p className="font-medium text-lg">ZIP hier ablegen</p>
          <p className="text-muted-foreground text-sm">Daraus wird ein neues Projekt.</p>
        </div>
      )}
    </section>
  );
}
