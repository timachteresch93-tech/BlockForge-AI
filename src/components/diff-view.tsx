import { ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { type DiffRow, diffFiles, type FileDiff } from "@/domain/diff";
import { baseName, type Files } from "@/domain/project";
import { cn } from "@/lib/utils";

/** Ab so vielen Dateien starten alle zugeklappt. */
const MAX_OPEN_FILES = 20;
/** Mehr Zeilen erscheinen erst auf Wunsch. */
const MAX_ROWS = 400;

/** Zeigt die Unterschiede zwischen zwei Ständen, optional nur für eine Datei. */
export function DiffView({ before, after, only }: { before: Files; after: Files; only?: string }) {
  const diffs = useMemo(() => diffFiles(before, after, only), [before, after, only]);
  if (!diffs.length)
    return (
      <p className="py-8 text-center text-muted-foreground text-sm">Keine Unterschiede gefunden.</p>
    );
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      {diffs.map((diff) => (
        <FileBlock
          key={diff.path}
          diff={diff}
          state={
            before[diff.path] === undefined
              ? "Neu"
              : after[diff.path] === undefined
                ? "Gelöscht"
                : null
          }
          defaultOpen={diffs.length <= MAX_OPEN_FILES}
        />
      ))}
    </div>
  );
}

function FileBlock({
  diff: { path, binary, added, removed, rows },
  state,
  defaultOpen,
}: {
  diff: FileDiff;
  state: "Neu" | "Gelöscht" | null;
  defaultOpen: boolean;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, MAX_ROWS);
  const folder = path.slice(0, -baseName(path).length);

  return (
    <Collapsible defaultOpen={defaultOpen} className="overflow-hidden rounded-lg border bg-card">
      <CollapsibleTrigger
        title={path}
        className="group flex w-full items-center gap-2 px-3 py-2 text-left text-xs outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <ChevronRight className="size-3.5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-90" />
        <span className="flex min-w-0 flex-1 font-mono">
          <span className="truncate text-muted-foreground">{folder}</span>
          <span className="max-w-full shrink-0 truncate">{baseName(path)}</span>
        </span>
        {state && <Badge variant="secondary">{state}</Badge>}
        {!binary && (
          <span className="shrink-0 font-mono tabular-nums">
            <span className="text-success">+{added}</span>{" "}
            <span className="text-destructive">−{removed}</span>
          </span>
        )}
      </CollapsibleTrigger>
      <CollapsibleContent className="border-t">
        {binary ? (
          <p className="px-3 py-2 text-muted-foreground text-xs">Binärdatei geändert</p>
        ) : (
          <div className="overflow-x-auto py-1 font-mono text-xs leading-5" data-selectable>
            <div className="w-max min-w-full">
              {shown.map((row, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: Zeilen haben keine eigene Kennung und werden nur gemeinsam ersetzt
                <Row key={index} row={row} />
              ))}
            </div>
            {shown.length < rows.length && (
              <Button variant="ghost" size="xs" className="m-1" onClick={() => setAll(true)}>
                Alle {rows.length} Zeilen anzeigen
              </Button>
            )}
          </div>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}

const SIGN = { same: " ", add: "+", remove: "−" };

function Row({ row }: { row: DiffRow }) {
  if (row.kind === "gap")
    return (
      <div className="my-1 select-none bg-muted/50 px-3 text-muted-foreground leading-4">⋯</div>
    );
  return (
    <div
      className={cn(
        "flex whitespace-pre pr-3",
        row.kind === "add" && "bg-success/12",
        row.kind === "remove" && "bg-destructive/12",
      )}
    >
      <span
        className={cn(
          "w-7 shrink-0 select-none text-center text-muted-foreground",
          row.kind === "add" && "text-success",
          row.kind === "remove" && "text-destructive",
        )}
      >
        {SIGN[row.kind]}
      </span>
      <span>{row.text || " "}</span>
    </div>
  );
}
