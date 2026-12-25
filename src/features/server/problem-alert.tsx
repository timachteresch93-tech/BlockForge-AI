import { useNavigate } from "@tanstack/react-router";
import { Lightbulb, Sparkles, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { setDebugLog } from "@/stores/debug";
import { fixServerError } from "@/stores/flows/chat";
import { getProject, openProject } from "@/stores/projects";
import { isRunning, useIsRunning } from "@/stores/run";
import { serverProblem, useServer } from "@/stores/server";

/** Erscheint, sobald das Log einen Fehler enthält. */
export function ProblemAlert() {
  const navigate = useNavigate();
  const failed = useServer((s) => s.errors > 0);
  const projectId = useServer((s) => s.projectId);
  const running = useIsRunning();
  if (!failed || !getProject(projectId)) return null;

  const explain = () => {
    setDebugLog(serverProblem());
    // Fundstellen sollen auf das getestete Projekt zeigen
    if (projectId) openProject(projectId);
    void navigate({ to: "/debug" });
  };
  const fix = () => {
    if (isRunning()) return;
    void fixServerError();
    void navigate({ to: "/workspace" });
  };

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-5 py-3 text-sm"
    >
      <TriangleAlert className="size-4 shrink-0 text-destructive" />
      <p className="min-w-48 flex-1">
        <span className="font-medium text-destructive">Der Server meldet einen Fehler.</span>{" "}
        <span className="text-muted-foreground">
          {running ? "Warte, bis der laufende Vorgang fertig ist." : "Die KI kann ihn untersuchen."}
        </span>
      </p>
      <div className="flex gap-2">
        <Button variant="outline" onClick={explain}>
          <Lightbulb />
          Erklären
        </Button>
        <Button disabled={running} onClick={fix}>
          <Sparkles />
          Mit KI beheben
        </Button>
      </div>
    </div>
  );
}
