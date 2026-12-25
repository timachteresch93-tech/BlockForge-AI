import { useNavigate } from "@tanstack/react-router";
import { FileCode, SearchX, Sparkles, TriangleAlert } from "lucide-react";
import { useDeferredValue, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { analyzeLog, type LogReference } from "@/domain/log-analysis";
import { baseName, type Project } from "@/domain/project";
import { openLine } from "@/features/workspace/open-line";
import { useDebug } from "@/stores/debug";
import { attachLog } from "@/stores/flows/chat";

function References({ refs }: { refs: LogReference[] }) {
  const navigate = useNavigate();
  if (!refs.length) return null;
  return (
    <div>
      <h3 className="mb-2 text-muted-foreground">Stellen in deinem Projekt</h3>
      <div className="flex flex-wrap gap-2">
        {refs.map(({ file, line }) => (
          <Button
            key={`${file}:${line}`}
            size="sm"
            variant="outline"
            title={file}
            className="font-mono text-xs"
            onClick={() => {
              openLine(file, line);
              void navigate({ to: "/workspace" });
            }}
          >
            <FileCode />
            {baseName(file)}:{line}
          </Button>
        ))}
      </div>
    </div>
  );
}

export function LogResult({ project }: { project: Project }) {
  const navigate = useNavigate();
  const log = useDebug((s) => s.log);
  // Große Logs sollen das Tippen nicht bremsen
  const settled = useDeferredValue(log);
  const { items, refs } = useMemo(
    () => analyzeLog(settled, project.files),
    [settled, project.files],
  );
  if (!log.trim()) return null;

  const askAi = () => {
    attachLog(project.id, log);
    void navigate({ to: "/workspace" });
  };

  return (
    <Card className="gap-4 px-5 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-medium">Ergebnis</h2>
        <Button onClick={askAi}>
          <Sparkles />
          An den KI-Chat senden
        </Button>
      </div>
      {items.length ? (
        <ul className="flex flex-col gap-4" aria-live="polite">
          {items.map(({ title, help }) => (
            <li key={title} className="flex gap-3">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
              <div className="min-w-0" data-selectable>
                <p className="font-medium">{title}</p>
                <p className="wrap-anywhere mt-0.5 text-pretty text-muted-foreground">{help}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="flex items-center gap-3 text-muted-foreground">
          <SearchX className="size-4 shrink-0" />
          Kein bekannter Fehler gefunden. Die KI kann das Log genauer untersuchen.
        </p>
      )}
      <References refs={refs} />
    </Card>
  );
}
