import { useState } from "react";
import { DiffView } from "@/components/diff-view";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { type Project, sameFiles } from "@/domain/project";
import { useProjects } from "@/stores/projects";

export function ChangesTab({ project: { files, history } }: { project: Project }) {
  const [scope, setScope] = useState<"file" | "all">("file");
  const activeFile = useProjects((s) => s.activeFile);
  const only = scope === "file" && activeFile ? activeFile : undefined;
  // Letzter Stand, der sich vom jetzigen unterscheidet
  const base = history.find((stand) =>
    only ? stand.files[only] !== files[only] : !sameFiles(stand.files, files),
  );

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b px-3 py-1.5">
        <ToggleGroup
          type="single"
          size="sm"
          variant="outline"
          aria-label="Umfang"
          value={scope}
          onValueChange={(value) => (value === "file" || value === "all") && setScope(value)}
        >
          <ToggleGroupItem value="file" className="px-2.5 text-xs">
            Diese Datei
          </ToggleGroupItem>
          <ToggleGroupItem value="all" className="px-2.5 text-xs">
            Alle Dateien
          </ToggleGroupItem>
        </ToggleGroup>
        {base && (
          <p className="min-w-0 truncate text-muted-foreground text-xs" title={base.label}>
            Seit Stand #{base.n}: {base.label}
          </p>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3 [scrollbar-width:thin]">
        {base ? (
          <DiffView before={base.files} after={files} only={only} />
        ) : (
          <p className="py-8 text-center text-muted-foreground text-sm text-balance">
            {only
              ? "Diese Datei ist in allen gespeicherten Ständen gleich."
              : "Seit dem Anlegen des Projekts hat sich nichts geändert."}
          </p>
        )}
      </div>
    </div>
  );
}
