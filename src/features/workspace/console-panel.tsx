import { ChevronUp, Trash2 } from "lucide-react";
import { LogView } from "@/components/log-view";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Project } from "@/domain/project";
import { javaFor, OUTPUT_LABEL, SOFTWARE } from "@/domain/software";
import { cn } from "@/lib/utils";
import { clearConsole, type RunView, useRunView } from "@/stores/run";

const STATE: Record<RunView["consoleState"], { label: string; className: string }> = {
  idle: { label: "Bereit", className: "bg-muted text-muted-foreground" },
  checking: { label: "Prüfung läuft", className: "bg-primary/12 text-primary" },
  building: { label: "Build läuft", className: "bg-primary/12 text-primary" },
  error: { label: "Fehler", className: "bg-destructive/12 text-destructive" },
};

export function ConsolePanel({
  project: { id, sw, ver },
  open,
  onToggle,
}: {
  project: Project;
  open: boolean;
  onToggle: () => void;
}) {
  const { console: lines, consoleState } = useRunView(id);
  const java = javaFor(sw, ver);
  const state = STATE[consoleState];
  return (
    <section aria-label="Konsole" className="flex h-full flex-col bg-card">
      <div className="flex h-9 shrink-0 items-center gap-1 pr-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="flex h-full min-w-0 flex-1 items-center gap-2 pl-3 text-left text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
          <ChevronUp
            className={cn(
              "size-3.5 text-muted-foreground transition-transform",
              open && "rotate-180",
            )}
          />
          <span className="font-medium">Konsole</span>
          <Badge className={state.className}>{state.label}</Badge>
          <span className="truncate text-muted-foreground">
            {java ? `Gradle, Java ${java}` : OUTPUT_LABEL[SOFTWARE[sw].output]}
          </span>
        </button>
        {open && lines.length > 0 && (
          <Button variant="ghost" size="xs" onClick={clearConsole}>
            <Trash2 />
            Leeren
          </Button>
        )}
      </div>
      {open &&
        (lines.length ? (
          <LogView lines={lines} showTime empty="" className="flex-1 border-t" />
        ) : (
          <p className="border-t px-4 py-3 text-muted-foreground text-xs">
            Noch keine Ausgabe. Sie erscheint hier, sobald du dein Projekt baust.
          </p>
        ))}
    </section>
  );
}
