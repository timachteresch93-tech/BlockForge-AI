import { useNavigate } from "@tanstack/react-router";
import { CircleCheck, OctagonX, TriangleAlert, WandSparkles } from "lucide-react";
import { useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { checkProject, type Issue, isError } from "@/domain/check";
import { baseName, type Project } from "@/domain/project";
import { openLine } from "@/features/workspace/open-line";
import { fixProject } from "@/stores/flows/project";
import { useProjectBusy } from "@/stores/run";
import { getSettings } from "@/stores/settings";

function IssueRow({ issue }: { issue: Issue }) {
  const navigate = useNavigate();
  const { file, msg, fix } = issue;
  const error = isError(issue);
  const Icon = error ? OctagonX : TriangleAlert;
  return (
    <li className="flex items-start gap-3 px-5 py-3">
      <Icon
        aria-label={error ? "Fehler" : "Hinweis"}
        className={`mt-0.5 size-4 shrink-0 ${error ? "text-destructive" : "text-warning"}`}
      />
      <div className="min-w-0 flex-1">
        <p className="wrap-anywhere" data-selectable>
          {msg}
        </p>
        {file && (
          <Button
            variant="link"
            title={file}
            className="h-auto max-w-full justify-start p-0 font-mono text-muted-foreground text-xs"
            onClick={() => {
              openLine(file, 1);
              void navigate({ to: "/workspace" });
            }}
          >
            {baseName(file)}
          </Button>
        )}
      </div>
      {error && fix && <Badge variant="secondary">Automatisch behebbar</Badge>}
    </li>
  );
}

export function ProjectCheck({ project }: { project: Project }) {
  const busy = useProjectBusy(project.id);
  const issues = useMemo(() => checkProject(project, getSettings()), [project]);
  const fixable = issues.some((issue) => isError(issue) && issue.fix);
  return (
    <Card className="gap-0 py-0">
      <div className="flex min-h-17 flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div>
          <h2 className="font-medium">Projektprüfung</h2>
          <p className="text-muted-foreground">
            Sucht in deinem Code nach typischen Fehlern, zum Beispiel fehlenden Dateien.
          </p>
        </div>
        {fixable && (
          <Button disabled={busy} onClick={() => fixProject(project.id)}>
            <WandSparkles />
            Automatisch beheben
          </Button>
        )}
      </div>
      {issues.length ? (
        <ul className="divide-y border-t">
          {issues.map((issue) => (
            <IssueRow key={`${issue.file}:${issue.msg}`} issue={issue} />
          ))}
        </ul>
      ) : (
        <p className="flex items-center gap-3 border-t px-5 py-4 text-success">
          <CircleCheck className="size-4 shrink-0" />
          Keine Fehler gefunden.
        </p>
      )}
    </Card>
  );
}
