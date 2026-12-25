import { Code2, Eye, GitCompare, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { baseName, type Project } from "@/domain/project";
import { saveSnapshot } from "@/stores/flows/project";
import { useHasUnsaved, useProjects } from "@/stores/projects";
import { useProjectBusy } from "@/stores/run";
import { ChangesTab } from "./changes-tab";
import { EditorTab } from "./editor/editor-tab";
import { FileIcon } from "./files/file-icon";
import { PreviewTab } from "./preview-tab";
import { type RightTab, setTab, useWorkspaceView } from "./view-state";

const TABS = [
  { id: "editor", label: "Editor", icon: Code2 },
  { id: "changes", label: "Änderungen", icon: GitCompare },
  { id: "preview", label: "Vorschau", icon: Eye },
] as const;

export function RightPanel({ project }: { project: Project }) {
  const tab = useWorkspaceView((s) => s.tab);
  return (
    <Tabs
      value={tab}
      onValueChange={(value) => setTab(value as RightTab)}
      className="h-full min-w-0 gap-0"
    >
      <div className="@container flex h-10 shrink-0 items-center border-b px-1.5">
        <TabsList variant="line" className="h-full! w-full justify-start">
          {TABS.map(({ id, label, icon: Icon }) => (
            <TabsTrigger
              key={id}
              value={id}
              className="h-full flex-none px-2 text-xs after:bottom-0! after:bg-primary"
            >
              <Icon className="hidden size-3.5 @xs:block" />
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      <TabsContent value="editor" className="flex min-h-0 flex-col">
        <FileBar project={project} />
        <div className="min-h-0 flex-1">
          <EditorTab project={project} />
        </div>
      </TabsContent>
      <TabsContent value="changes" className="min-h-0">
        <ChangesTab project={project} />
      </TabsContent>
      <TabsContent value="preview" className="min-h-0">
        <PreviewTab project={project} />
      </TabsContent>
    </Tabs>
  );
}

/** Welche Datei ist offen, und ist sie gesperrt oder noch nicht gespeichert? */
function FileBar({ project }: { project: Project }) {
  const path = useProjects((s) => s.activeFile);
  const busy = useProjectBusy(project.id);
  const unsaved = useHasUnsaved();
  if (path === null || project.files[path] === undefined) return null;
  const name = baseName(path);
  return (
    <div className="flex h-8 shrink-0 items-center gap-2 border-b px-3 text-xs">
      <FileIcon path={path} className="size-3.5 shrink-0 text-primary" />
      <span className="flex min-w-0 flex-1" title={path}>
        <span className="shrink-0 font-medium">{name}</span>
        <span className="ml-2 truncate text-muted-foreground">
          {path.slice(0, -name.length - 1)}
        </span>
      </span>
      {busy && (
        <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
          <Lock className="size-3" />
          Gesperrt
        </span>
      )}
      {unsaved && !busy && (
        <Button size="xs" variant="ghost" title="Strg S" onClick={() => void saveSnapshot()}>
          Speichern
        </Button>
      )}
    </div>
  );
}
