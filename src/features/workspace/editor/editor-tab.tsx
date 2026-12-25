import { FileCode2 } from "lucide-react";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { formatSize } from "@/domain/format";
import { contentToBytes, imageUrl, isBinary, type Project } from "@/domain/project";
import { useProjects } from "@/stores/projects";
import { CodeEditor } from "./code-editor";

export function EditorTab({ project }: { project: Project }) {
  const path = useProjects((s) => s.activeFile);
  const content = path === null ? undefined : project.files[path];
  if (path === null || content === undefined)
    return (
      <Empty className="h-full">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FileCode2 />
          </EmptyMedia>
          <EmptyTitle>Keine Datei geöffnet</EmptyTitle>
          <EmptyDescription>Wähle links eine Datei aus oder lege eine neue an.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  if (isBinary(content)) return <BinaryFile path={path} content={content} />;
  return <CodeEditor projectId={project.id} />;
}

function BinaryFile({ path, content }: { path: string; content: string }) {
  const url = imageUrl(path, content);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 overflow-auto p-6">
      {url && (
        <img
          src={url}
          alt={path}
          className="max-h-[70%] min-w-24 max-w-full rounded-lg border bg-card object-contain p-2 [image-rendering:pixelated]"
        />
      )}
      <p className="text-muted-foreground text-sm">
        {url ? "Bild" : "Binärdatei"}, {formatSize(contentToBytes(content).length)}
      </p>
    </div>
  );
}
