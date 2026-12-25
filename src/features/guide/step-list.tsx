import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { toast } from "sonner";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { serverAddress } from "@/domain/server-plan";
import { host, inApp, toHostError } from "@/lib/host";
import { cn } from "@/lib/utils";
import { useAiReady } from "@/stores/ai";
import { useCurrentProject, useProjects } from "@/stores/projects";
import { useSettings } from "@/stores/settings";
import { type GuideStep, guideSteps } from "./guide-content";
import { GuideText } from "./guide-text";

/** Schritte, deren Abschluss die App selbst erkennt. */
function useDoneSteps(): Set<GuideStep["id"]> {
  const withAi = useSettings((s) => s.aiMode === "ollama");
  const ready = useAiReady() && withAi;
  const started = useProjects((s) => s.projects.length > 0);
  const built = useProjects((s) => s.projects.some((p) => p.history.length > 1));
  const done = new Set<GuideStep["id"]>();
  if (ready) done.add("ai");
  if (started) done.add("project");
  if (built) done.add("build");
  return done;
}

export function StepList() {
  const port = useSettings((s) => s.srvPort);
  const done = useDoneSteps();
  const steps = guideSteps(serverAddress(port));
  const next = steps.find((step) => !done.has(step.id));

  return (
    <Accordion type="single" collapsible defaultValue={next?.id} className="gap-2">
      {steps.map((step, index) => (
        <AccordionItem
          key={step.id}
          value={step.id}
          className="rounded-xl border bg-card px-4 shadow-xs not-last:border-b"
        >
          <AccordionTrigger className="items-center gap-3 hover:no-underline">
            <StepMark number={index + 1} done={done.has(step.id)} />
            {step.title}
          </AccordionTrigger>
          <AccordionContent className="pl-10">
            <GuideText>{step.text}</GuideText>
            <StepAction action={step.action} />
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}

function StepMark({ number, done }: { number: number; done: boolean }) {
  return (
    <span
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-full text-xs tabular-nums",
        done ? "bg-success/15 text-success" : "bg-muted text-muted-foreground",
      )}
    >
      {done ? <Check className="size-4" aria-label="Erledigt" /> : number}
    </span>
  );
}

const openFolder = () =>
  host.openOutputFolder().catch((error) => toast.error(toHostError(error).message));

function StepAction({ action }: { action: GuideStep["action"] }) {
  const hasProject = useCurrentProject() !== null;
  if ("folder" in action)
    return inApp ? (
      <Button variant="outline" size="sm" className="mt-4" onClick={() => void openFolder()}>
        {action.label}
      </Button>
    ) : null;
  if (action.needsProject && !hasProject) return null;
  return (
    <Button asChild variant="outline" size="sm" className="mt-4 no-underline!">
      <Link to={action.to}>{action.label}</Link>
    </Button>
  );
}
