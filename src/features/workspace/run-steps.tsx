import { Check, Minus, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Fragment } from "react";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { STEPS, type StepState, useRunView } from "@/stores/run";

const STATE_LABEL: Record<StepState, string> = {
  wait: "offen",
  active: "läuft",
  done: "erledigt",
  error: "Fehler",
  skip: "übersprungen",
};

/** Fortschritt des laufenden oder letzten Vorgangs. Ohne Vorgang unsichtbar. */
export function RunSteps({ projectId }: { projectId: string }) {
  const { steps } = useRunView(projectId);
  const visible = STEPS.some(({ id }) => steps[id] !== "wait");
  // In schmalen Spalten steht nur der Schritt mit Namen da, auf den es gerade ankommt
  const current =
    STEPS.find(({ id }) => steps[id] === "active") ??
    STEPS.findLast(({ id }) => steps[id] === "error") ??
    STEPS.findLast(({ id }) => steps[id] === "done");
  return (
    <AnimatePresence initial={false}>
      {visible && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="@container shrink-0 overflow-hidden border-b"
        >
          <ol
            aria-label="Fortschritt"
            className="flex h-10 items-center justify-between gap-1.5 px-2 @xs:px-4"
          >
            {STEPS.map(({ id, label }, index) => (
              <Fragment key={id}>
                {index > 0 && (
                  <li aria-hidden className="hidden h-px min-w-2 flex-1 bg-border @xs:block">
                    <motion.div
                      className="h-full origin-left bg-primary/60"
                      initial={false}
                      animate={{ scaleX: steps[id] === "wait" ? 0 : 1 }}
                    />
                  </li>
                )}
                <Step label={label} state={steps[id]} current={id === current?.id} />
              </Fragment>
            ))}
          </ol>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Step({ label, state, current }: { label: string; state: StepState; current: boolean }) {
  return (
    <li
      title={`${label}: ${STATE_LABEL[state]}`}
      aria-current={state === "active" ? "step" : undefined}
      className={cn(
        "flex shrink-0 items-center gap-1.5 text-muted-foreground text-xs transition-colors",
        state === "active" && "font-medium text-foreground",
        state === "error" && "font-medium text-destructive",
      )}
    >
      <motion.span
        key={state}
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="flex size-4 items-center justify-center"
      >
        <StepIcon state={state} />
      </motion.span>
      <span className={cn(!current && "sr-only @xl:not-sr-only")}>{label}</span>
      <span className="sr-only">{STATE_LABEL[state]}</span>
    </li>
  );
}

function StepIcon({ state }: { state: StepState }) {
  if (state === "active") return <Spinner className="size-3.5 text-primary" aria-hidden />;
  if (state === "done") return <Check className="size-3.5 text-success" />;
  if (state === "error") return <X className="size-3.5" />;
  if (state === "skip") return <Minus className="size-3.5 opacity-60" />;
  return <span className="size-1.5 rounded-full bg-border" />;
}
