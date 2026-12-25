import { useVirtualizer } from "@tanstack/react-virtual";
import { ChevronUp, Copy, Trash2 } from "lucide-react";
import { useRef } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatClock } from "@/domain/format";
import type { Project } from "@/domain/project";
import { javaFor, OUTPUT_LABEL, SOFTWARE } from "@/domain/software";
import { cn } from "@/lib/utils";
import type { LogEntry } from "@/stores/log-lines";
import { clearConsole, type RunView, useRunView } from "@/stores/run";

const STATE: Record<RunView["consoleState"], { label: string; className: string }> = {
  idle: { label: "Bereit", className: "bg-muted text-muted-foreground" },
  checking: { label: "Prüfung läuft", className: "bg-primary/12 text-primary" },
  building: { label: "Build läuft", className: "bg-primary/12 text-primary" },
  error: { label: "Fehler", className: "bg-destructive/12 text-destructive" },
};
const LINE: Record<LogEntry["kind"], string> = {
  "": "",
  info: "font-medium",
  ok: "text-success",
  warn: "text-warning",
  err: "text-destructive",
  cmd: "text-muted-foreground",
};

async function copyLines(lines: LogEntry[]) {
  const text = lines.map((l) => `[${formatClock(l.ts)}] ${l.text}`).join("\n");
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Konsole kopiert");
  } catch {
    toast.error("Kopieren hat nicht geklappt");
  }
}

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
          <>
            <Button variant="ghost" size="xs" onClick={() => void copyLines(lines)}>
              <Copy />
              Kopieren
            </Button>
            <Button variant="ghost" size="xs" onClick={clearConsole}>
              <Trash2 />
              Leeren
            </Button>
          </>
        )}
      </div>
      {open &&
        (lines.length ? (
          <LogLines lines={lines} />
        ) : (
          <p className="border-t px-4 py-3 text-muted-foreground text-xs">
            Noch keine Ausgabe. Sie erscheint hier, sobald du dein Projekt baust.
          </p>
        ))}
    </section>
  );
}

function LogLines({ lines }: { lines: LogEntry[] }) {
  const scroller = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: lines.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => 20,
    getItemKey: (index) => lines[index]?.id ?? index,
    overscan: 15,
    anchorTo: "end",
    followOnAppend: true,
    initialOffset: () => Number.MAX_SAFE_INTEGER,
  });
  return (
    <div
      ref={scroller}
      role="log"
      // biome-ignore lint/a11y/noNoninteractiveTabindex: scrollbarer Bereich muss mit der Tastatur erreichbar sein
      tabIndex={0}
      aria-label="Ausgabe"
      data-selectable
      className="min-h-0 flex-1 overflow-y-auto border-t py-1.5 font-mono text-xs leading-5 outline-none [scrollbar-width:thin] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
    >
      <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map(({ key, index, start }) => {
          const line = lines[index];
          return (
            line && (
              <div
                key={key}
                ref={virtualizer.measureElement}
                data-index={index}
                className="absolute top-0 left-0 flex w-full gap-3 px-3"
                style={{ transform: `translateY(${start}px)` }}
              >
                <span className="shrink-0 select-none text-muted-foreground tabular-nums">
                  {formatClock(line.ts)}
                </span>
                <span className={cn("min-w-0 whitespace-pre-wrap break-words", LINE[line.kind])}>
                  {line.text}
                </span>
              </div>
            )
          );
        })}
      </div>
    </div>
  );
}
