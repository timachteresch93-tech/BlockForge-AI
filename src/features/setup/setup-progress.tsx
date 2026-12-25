import NumberFlow from "@number-flow/react";
import { Link } from "@tanstack/react-router";
import { Check, Pause } from "lucide-react";
import { Page } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { modelName } from "@/domain/models";
import { cn } from "@/lib/utils";
import type { SetupJob } from "@/stores/ai";
import { useSettings } from "@/stores/settings";
import { ModelLogo } from "./model-logo";

const STEPS = ["KI-Programm", "Modell laden", "Erster Start"];

export function SetupProgress({ job, onPause }: { job: SetupJob; onPause: () => void }) {
  const { model, step, text, pct, eta } = job;
  const motion = useSettings((s) => s.motion);
  const known = pct >= 0;

  return (
    <Page
      className="max-w-3xl"
      title={`${modelName(model)} wird eingerichtet`}
      description="Du musst nichts weiter tun. Lass die App geöffnet, du kannst dich inzwischen umsehen."
    >
      <Card>
        <CardContent className="gap-6">
          <Steps current={step} />
          <div className="flex items-end justify-between gap-4">
            <span className="flex size-12 items-center justify-center rounded-xl bg-muted">
              <ModelLogo model={model} className="size-7" />
            </span>
            {known && (
              <NumberFlow
                value={pct}
                suffix=" %"
                animated={motion}
                className="font-semibold text-4xl tabular-nums tracking-tight"
              />
            )}
          </div>
          <div className="space-y-2">
            <Progress
              value={known ? pct : 100}
              aria-label="Fortschritt der Einrichtung"
              aria-valuenow={known ? pct : undefined}
              aria-valuetext={text}
              className={cn(
                "h-2.5",
                !known && "animate-pulse *:data-[slot=progress-indicator]:opacity-40",
              )}
            />
            <div className="flex flex-wrap justify-between gap-x-4 text-muted-foreground text-sm">
              <span className="tabular-nums">{text}</span>
              <span>{eta}</span>
            </div>
          </div>
        </CardContent>
        <CardFooter className="justify-between gap-2 border-t">
          <Button asChild variant="ghost">
            <Link to="/guide">Anleitung lesen</Link>
          </Button>
          <Button variant="outline" onClick={onPause}>
            <Pause />
            Anhalten
          </Button>
        </CardFooter>
      </Card>
    </Page>
  );
}

function Steps({ current }: { current: SetupJob["step"] }) {
  return (
    <ol className="grid grid-cols-3 gap-3" aria-label={`Schritt ${current} von 3`}>
      {STEPS.map((label, index) => {
        const step = index + 1;
        const active = step === current;
        const done = step < current;
        return (
          <li
            key={label}
            aria-current={active ? "step" : undefined}
            className={cn(
              "flex items-center gap-2 border-t-2 pt-3 text-sm",
              active || done ? "border-primary" : "text-muted-foreground",
              active && "font-medium",
            )}
          >
            <span className="flex size-4 items-center justify-center text-primary [&_svg]:size-4">
              {done && <Check />}
              {active && <Spinner aria-hidden />}
              {step > current && <span className="text-muted-foreground text-xs">{step}</span>}
            </span>
            {label}
          </li>
        );
      })}
    </ol>
  );
}
