import { FilePlus2 } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { Button } from "@/components/ui/button";
import { askNewFile } from "@/stores/flows/project";
import { useProjects } from "@/stores/projects";
import { useProjectBusy } from "@/stores/run";
import { FileTree } from "./file-tree";

export function FilePanel({ projectId }: { projectId: string }) {
  const busy = useProjectBusy(projectId);
  // Beim Tippen ändern sich nur Inhalte, der Baum hängt allein an den Pfaden
  const paths = useProjects(
    useShallow((s) => Object.keys(s.projects.find((p) => p.id === projectId)?.files ?? {})),
  );
  return (
    <section aria-label="Projektdateien" className="flex h-full min-w-0 flex-col bg-sidebar">
      <div className="flex h-10 shrink-0 items-center justify-between border-b pr-1.5 pl-3">
        <h2 className="truncate font-medium text-muted-foreground text-xs">
          Dateien <span className="tabular-nums opacity-70">{paths.length}</span>
        </h2>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Neue Datei"
          title="Neue Datei"
          disabled={busy}
          onClick={() => void askNewFile(projectId)}
        >
          <FilePlus2 />
        </Button>
      </div>
      <FileTree key={projectId} projectId={projectId} paths={paths} readOnly={busy} />
    </section>
  );
}
