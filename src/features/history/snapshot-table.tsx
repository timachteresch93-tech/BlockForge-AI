import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { GitCompare, History, RotateCcw, Trash2 } from "lucide-react";
import { useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime } from "@/domain/format";
import { type Project, type Snapshot, sameFiles } from "@/domain/project";
import { askDeleteSnapshot, askRestoreSnapshot } from "@/stores/flows/project";

type Row = Snapshot & {
  projectId: string;
  /** Entspricht genau den jetzigen Dateien */
  current: boolean;
  onCompare: () => void;
};

const column = createColumnHelper<Row>();
const COLUMNS = [
  column.accessor("n", {
    header: "Stand",
    cell: ({ getValue }) => (
      <span className="font-medium font-mono tabular-nums">#{getValue()}</span>
    ),
  }),
  column.accessor("label", {
    header: "Beschreibung",
    cell: ({ row: { original }, getValue }) => (
      <div className="flex items-center gap-2">
        <span className="truncate" title={getValue()}>
          {getValue()}
        </span>
        {original.current && (
          <Badge variant="secondary" className="bg-success/12 text-success">
            Aktuell
          </Badge>
        )}
      </div>
    ),
  }),
  column.accessor("ts", {
    header: "Zeitpunkt",
    cell: ({ getValue }) => (
      <span className="text-muted-foreground tabular-nums">{formatDateTime(getValue())}</span>
    ),
  }),
  column.display({
    id: "actions",
    header: () => <span className="sr-only">Aktionen</span>,
    cell: ({ row: { original } }) => <Actions {...original} />,
  }),
];

const WIDTH: Record<string, string> = {
  n: "w-20 pl-5",
  // max-w-0 lässt lange Beschreibungen kürzen, statt die Tabelle zu verbreitern
  label: "w-full max-w-0",
  actions: "pr-3 text-right",
};

function Actions({ id, n, projectId, current, onCompare }: Row) {
  return (
    <div className="flex justify-end gap-1">
      {!current && (
        <>
          <Button
            size="sm"
            variant="ghost"
            title="Vergleichen"
            aria-label={`Stand ${n} vergleichen`}
            onClick={onCompare}
          >
            <GitCompare />
            <span className="hidden @3xl:inline">Vergleichen</span>
          </Button>
          <Button
            size="sm"
            variant="ghost"
            title="Wiederherstellen"
            aria-label={`Stand ${n} wiederherstellen`}
            onClick={() => void askRestoreSnapshot(projectId, id)}
          >
            <RotateCcw />
            <span className="hidden @3xl:inline">Wiederherstellen</span>
          </Button>
        </>
      )}
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={`Stand ${n} löschen`}
        title="Löschen"
        className="text-muted-foreground hover:text-destructive"
        onClick={() => void askDeleteSnapshot(projectId, id)}
      >
        <Trash2 />
      </Button>
    </div>
  );
}

export function SnapshotTable({
  project: { id: projectId, history, files },
  onCompare,
}: {
  project: Project;
  onCompare: (snapshotId: string) => void;
}) {
  const data = useMemo(
    () =>
      history.map((snapshot) => ({
        ...snapshot,
        projectId,
        current: sameFiles(snapshot.files, files),
        onCompare: () => onCompare(snapshot.id),
      })),
    [history, files, projectId, onCompare],
  );
  const table = useReactTable({
    data,
    columns: COLUMNS,
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
  });

  if (!data.length)
    return (
      <Empty className="rounded-xl border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <History />
          </EmptyMedia>
          <EmptyTitle>Noch keine Stände</EmptyTitle>
          <EmptyDescription>
            Speichere einen Stand, damit du später hierher zurückkehren kannst.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );

  return (
    <Card className="@container py-0">
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id} className="hover:bg-transparent">
              {group.headers.map(({ id, column: { columnDef }, getContext }) => (
                <TableHead key={id} className={WIDTH[id]}>
                  {flexRender(columnDef.header, getContext())}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((row) => (
            <TableRow key={row.id}>
              {row.getVisibleCells().map((cell) => (
                <TableCell key={cell.id} className={WIDTH[cell.column.id]}>
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}
