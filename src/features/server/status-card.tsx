import { Link } from "@tanstack/react-router";
import { CircleCheck, CircleStop, OctagonX, Play, RotateCw, Server, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import type { ServerPlan } from "@/domain/server-plan";
import { cn } from "@/lib/utils";
import { stopTest, testPlugin } from "@/stores/flows/test-server";
import { getProject } from "@/stores/projects";
import { useRun } from "@/stores/run";
import { useForeignServer, useServer } from "@/stores/server";

type Look = { icon: typeof Server; tone: string; title: string };

const OFF: Look = { icon: Server, tone: "bg-muted text-muted-foreground", title: "Gestoppt" };

function useLook(isProxy: boolean, foreign: boolean): Look {
  const { state, text, crashed } = useServer();
  if (foreign && state === "off") return OFF;
  if (foreign && state === "on") return { ...OFF, title: "Läuft für ein anderes Projekt" };
  if (state === "on")
    return {
      icon: CircleCheck,
      tone: "bg-success/12 text-success",
      title: isProxy ? "Läuft" : "Läuft, du kannst beitreten",
    };
  if (state === "work")
    return { icon: Server, tone: "bg-primary/12 text-primary", title: text || "Startet" };
  if (state === "stop")
    return {
      icon: CircleStop,
      tone: "bg-warning/12 text-warning",
      title: text || "Wird gestoppt",
    };
  if (crashed)
    return {
      icon: OctagonX,
      tone: "bg-destructive/12 text-destructive",
      title: text || "Der Testserver wurde beendet.",
    };
  return OFF;
}

const START_HINT =
  "Ein Klick baut dein Projekt, lädt beim ersten Mal den echten Server und startet ihn mit deinem Plugin.";

export function StatusCard({
  plan,
  projectId,
}: {
  plan: ServerPlan & { ok: true };
  projectId: string;
}) {
  const { state, crashed, pct, projectId: serverProject } = useServer();
  const foreign = useForeignServer(projectId);
  const run = useRun((s) => s.active);
  const rebuilding = state === "on" && run?.kind === "test";
  const { icon: Icon, tone, title } = useLook(plan.kind === "velocity", foreign);
  const busy = state === "work" || state === "stop";
  const otherName = getProject(serverProject)?.name;
  const hint = [state === "off" && (foreign || !crashed) && START_HINT, plan.note]
    .filter(Boolean)
    .join(" ");

  return (
    <Card className="gap-4 px-5 py-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className={cn("flex size-11 shrink-0 items-center justify-center rounded-lg", tone)}>
          {busy ? <Spinner className="size-5" /> : <Icon className="size-5" />}
        </div>
        <div className="min-w-56 flex-1">
          <p className="font-medium text-base" role="status" data-selectable>
            {title}
          </p>
          {hint && <p className="mt-0.5 text-pretty text-muted-foreground">{hint}</p>}
        </div>
        <div className="flex gap-2">
          {state !== "off" && (
            <Button
              variant="destructive"
              disabled={state === "stop"}
              onClick={() => void stopTest()}
            >
              <Square />
              Stoppen
            </Button>
          )}
          {!busy && (
            <Button disabled={run !== null} onClick={() => void testPlugin()}>
              {rebuilding ? <Spinner /> : state === "on" ? <RotateCw /> : <Play />}
              {rebuilding
                ? "Wird neu gebaut"
                : state === "on"
                  ? "Neu bauen und neu starten"
                  : "Plugin testen"}
            </Button>
          )}
        </div>
      </div>
      {busy && (
        <div className="flex items-center gap-3">
          <Progress
            value={pct < 0 ? 100 : pct}
            aria-label="Fortschritt"
            className={cn(pct < 0 && "animate-pulse")}
          />
          {pct >= 0 && (
            <span className="shrink-0 text-muted-foreground text-xs tabular-nums">{pct} %</span>
          )}
        </div>
      )}
      {run?.projectId === projectId && (
        <Button asChild variant="link" className="h-auto self-start p-0">
          <Link to="/workspace">Ausgabe im Arbeitsbereich ansehen</Link>
        </Button>
      )}
      {foreign && state !== "off" && (
        <p className="rounded-md bg-warning/10 px-3 py-2 text-warning">
          Der Server läuft gerade für {otherName ? `„${otherName}“` : "ein anderes Projekt"}. „Neu
          bauen und neu starten“ wechselt zu diesem Projekt.
        </p>
      )}
    </Card>
  );
}
