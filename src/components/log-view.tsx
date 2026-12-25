import { useVirtualizer } from "@tanstack/react-virtual";
import { ArrowDown, Copy } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatClock } from "@/domain/format";
import { copyText } from "@/lib/copy-text";
import { cn } from "@/lib/utils";
import type { LogEntry } from "@/stores/log-lines";

const COLOR: Record<LogEntry["kind"], string> = {
  "": "",
  info: "text-foreground",
  ok: "text-success",
  warn: "text-warning",
  err: "text-destructive",
  cmd: "font-medium text-primary",
};
/** So nah am Ende (in Pixeln) gilt die Ansicht noch als „ganz unten“. */
const END_THRESHOLD = 40;

/** Ausgabe von Build oder Server. Folgt neuen Zeilen nur, solange man ganz unten ist. */
export function LogView({
  lines,
  empty,
  showTime = false,
  className,
}: {
  lines: LogEntry[];
  empty: string;
  showTime?: boolean;
  className?: string;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [atEnd, setAtEnd] = useState(true);
  const list = useVirtualizer({
    count: lines.length,
    getScrollElement: () => scroller.current,
    getItemKey: (index) => lines[index]?.id ?? index,
    estimateSize: () => 20,
    overscan: 12,
    // Alte Zeilen fallen vorne weg, die Ansicht soll dabei nicht springen
    anchorTo: "end",
  });

  const follow = useRef(true);
  const lastTop = useRef(0);
  const toEnd = () => {
    const element = scroller.current;
    if (!element) return;
    follow.current = true;
    element.scrollTop = element.scrollHeight;
    lastTop.current = element.scrollTop;
  };
  // Nach jedem Zeichnen: Umgebrochene Zeilen werden erst nach dem Messen höher
  useLayoutEffect(() => {
    if (follow.current) toEnd();
  });
  const onScroll = () => {
    const element = scroller.current;
    if (!element) return;
    const { scrollTop, scrollHeight, clientHeight } = element;
    const gap = scrollHeight - scrollTop - clientHeight;
    // Wächst die Ausgabe, ist man kurz nicht am Ende. Nur Hochscrollen beendet das Folgen.
    if (gap >= 1 && scrollTop < lastTop.current) follow.current = false;
    else if (gap < END_THRESHOLD) follow.current = true;
    lastTop.current = scrollTop;
    setAtEnd(follow.current);
  };

  const copy = () => void copyText(lines.map((line) => line.text).join("\n"), "Meldungen kopiert");

  return (
    <div className={cn("group/log relative min-h-0", className)}>
      <div
        ref={scroller}
        role="log"
        aria-label="Meldungen"
        aria-live="off"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: sonst lässt sich das Log nicht mit der Tastatur scrollen
        tabIndex={0}
        data-selectable
        className="h-full overflow-y-auto overflow-x-hidden px-5 py-3 font-mono text-muted-foreground text-xs leading-5 outline-none [overflow-anchor:none] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        onScroll={onScroll}
      >
        {lines.length === 0 && <p className="font-sans text-sm">{empty}</p>}
        <div className="relative" style={{ height: list.getTotalSize() }}>
          {list.getVirtualItems().map(({ index, key, start }) => {
            const line = lines[index];
            if (!line) return null;
            return (
              <div
                key={key}
                ref={list.measureElement}
                data-index={index}
                className="absolute inset-x-0 top-0 flex gap-3"
                style={{ transform: `translateY(${start}px)` }}
              >
                {showTime && (
                  <span className="shrink-0 select-none text-muted-foreground/70 tabular-nums">
                    {formatClock(line.ts)}
                  </span>
                )}
                <span
                  className={cn(
                    "min-h-5 min-w-0 flex-1 whitespace-pre-wrap wrap-anywhere",
                    COLOR[line.kind],
                  )}
                >
                  {line.text}
                </span>
              </div>
            );
          })}
        </div>
      </div>
      {lines.length > 0 && (
        <Button
          size="icon-sm"
          variant="outline"
          aria-label="Meldungen kopieren"
          title="Meldungen kopieren"
          className="absolute top-2 right-4 opacity-0 transition-opacity focus-visible:opacity-100 group-hover/log:opacity-100 dark:bg-popover"
          onClick={copy}
        >
          <Copy />
        </Button>
      )}
      {!atEnd && lines.length > 0 && (
        <Button
          size="sm"
          variant="outline"
          className="absolute right-4 bottom-3 shadow-md dark:bg-popover"
          onClick={toEnd}
        >
          <ArrowDown />
          Zum Ende
        </Button>
      )}
    </div>
  );
}
