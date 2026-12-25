import { ChevronRight, FilePlus2, Folder, FolderOpen, PencilLine, Trash2 } from "lucide-react";
import { type KeyboardEvent, memo, useEffect, useMemo, useRef, useState } from "react";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { cn } from "@/lib/utils";
import { askDeleteFile, askNewFile, askRenameFile } from "@/stores/flows/project";
import { selectFile, useProjects } from "@/stores/projects";
import { setTab, useWorkspaceView } from "../view-state";
import { FileIcon } from "./file-icon";
import { type TreeRow, treeRows } from "./tree";

const pathOf = (target: EventTarget) =>
  target instanceof Element
    ? (target.closest<HTMLElement>("[data-path]")?.dataset.path ?? null)
    : null;

export function FileTree({
  projectId,
  paths,
  readOnly,
}: {
  projectId: string;
  paths: string[];
  readOnly: boolean;
}) {
  const activeFile = useProjects((s) => s.activeFile);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  /** Zeile mit Tastaturfokus */
  const [focused, setFocused] = useState<string | null>(null);
  const [menuFile, setMenuFile] = useState<string | null>(null);
  const [menuFolder, setMenuFolder] = useState("");
  const tree = useRef<HTMLDivElement>(null);
  const rows = useMemo(() => treeRows(paths, collapsed), [paths, collapsed]);
  const element = (path: string) =>
    tree.current?.querySelector<HTMLElement>(`[data-path="${CSS.escape(path)}"]`);

  // Die geöffnete Datei ist immer sichtbar, auch wenn KI oder Suche sie gewählt haben
  useEffect(() => {
    if (!activeFile) return;
    setFocused(activeFile);
    setCollapsed((old) => {
      const next = new Set([...old].filter((folder) => !activeFile.startsWith(`${folder}/`)));
      return next.size === old.size ? old : next;
    });
    const frame = requestAnimationFrame(() =>
      tree.current
        ?.querySelector(`[data-path="${CSS.escape(activeFile)}"]`)
        ?.scrollIntoView({ block: "nearest" }),
    );
    return () => cancelAnimationFrame(frame);
  }, [activeFile]);

  const setOpen = (path: string, open: boolean) =>
    setCollapsed((old) => {
      const next = new Set(old);
      if (open) next.delete(path);
      else next.add(path);
      return next;
    });
  const activate = (row: TreeRow) => {
    setFocused(row.path);
    if (row.folder) return setOpen(row.path, collapsed.has(row.path));
    selectFile(row.path);
    if (useWorkspaceView.getState().tab === "preview") setTab("editor");
  };

  const focusRow = (target?: TreeRow) => target && element(target.path)?.focus();
  const rename = async (path: string) => {
    const next = await askRenameFile(projectId, path);
    if (next) setTimeout(() => element(next)?.focus());
  };
  /** Danach steht der Fokus auf der Nachbarzeile, sonst ginge er mit der Zeile verloren. */
  const removeFile = async (row: TreeRow, neighbor: TreeRow | undefined) => {
    if (await askDeleteFile(projectId, row.path)) setTimeout(() => focusRow(neighbor));
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const path = pathOf(event.target);
    const index = rows.findIndex((row) => row.path === path);
    const row = rows[index];
    if (!row || event.ctrlKey || event.altKey || event.metaKey) return;
    const isOpen = row.folder && !collapsed.has(row.path);
    const actions: Record<string, () => unknown> = {
      ArrowDown: () => focusRow(rows[index + 1]),
      ArrowUp: () => focusRow(rows[index - 1]),
      Home: () => focusRow(rows[0]),
      End: () => focusRow(rows.at(-1)),
      ArrowRight: () =>
        row.folder && (isOpen ? focusRow(rows[index + 1]) : setOpen(row.path, true)),
      ArrowLeft: () =>
        isOpen
          ? setOpen(row.path, false)
          : focusRow(rows.slice(0, index).findLast((other) => other.depth < row.depth)),
      Enter: () => activate(row),
      " ": () => activate(row),
      F2: () => !row.folder && void rename(row.path),
      Delete: () => {
        if (!row.folder) void removeFile(row, rows[index + 1] ?? rows[index - 1]);
      },
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  };

  const tabStop = rows.some((row) => row.path === focused) ? focused : rows[0]?.path;

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          ref={tree}
          role="tree"
          aria-label="Dateien"
          tabIndex={-1}
          className="min-h-0 flex-1 overflow-y-auto p-1.5 outline-none [scrollbar-width:thin]"
          onKeyDown={onKeyDown}
          onFocus={(event) => setFocused(pathOf(event.target) ?? focused)}
          onClick={(event) => {
            const path = pathOf(event.target);
            const row = rows.find((candidate) => candidate.path === path);
            if (row) activate(row);
          }}
          onContextMenu={(event) => {
            const path = pathOf(event.target);
            const file = path !== null && paths.includes(path);
            setMenuFile(file ? path : null);
            setMenuFolder(file ? path.split("/").slice(0, -1).join("/") : (path ?? ""));
          }}
        >
          {rows.map((row) => (
            <Row
              key={row.path}
              path={row.path}
              label={row.label}
              depth={row.depth}
              folder={row.folder}
              open={row.folder && !collapsed.has(row.path)}
              selected={row.path === activeFile}
              tabStop={row.path === tabStop}
            />
          ))}
          {!rows.length && (
            <p className="px-2 py-6 text-center text-muted-foreground text-xs">
              Dieses Projekt enthält noch keine Dateien.
            </p>
          )}
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-48">
        <ContextMenuItem
          disabled={readOnly}
          onSelect={() => void askNewFile(projectId, menuFolder)}
        >
          <FilePlus2 />
          Neue Datei
        </ContextMenuItem>
        {menuFile !== null && (
          <>
            <ContextMenuItem disabled={readOnly} onSelect={() => void rename(menuFile)}>
              <PencilLine />
              Umbenennen
            </ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem
              variant="destructive"
              disabled={readOnly}
              onSelect={() => void askDeleteFile(projectId, menuFile)}
            >
              <Trash2 />
              Löschen
            </ContextMenuItem>
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
}

const Row = memo(function Row({
  path,
  label,
  depth,
  folder,
  open,
  selected,
  tabStop,
}: TreeRow & { open: boolean; selected: boolean; tabStop: boolean }) {
  const FolderIcon = open ? FolderOpen : Folder;
  return (
    <div
      role="treeitem"
      data-path={path}
      title={path}
      aria-level={depth + 1}
      aria-expanded={folder ? open : undefined}
      aria-selected={selected}
      tabIndex={tabStop ? 0 : -1}
      style={{ paddingLeft: `${depth * 0.75 + 0.375}rem` }}
      className={cn(
        "flex h-7 cursor-default items-center gap-1.5 rounded-md pr-2 text-[0.8125rem] text-muted-foreground outline-none transition-colors hover:bg-sidebar-accent/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
        selected && "bg-sidebar-accent font-medium text-foreground",
      )}
    >
      {folder ? (
        <>
          <ChevronRight
            aria-hidden
            className={cn("size-3 shrink-0 transition-transform", open && "rotate-90")}
          />
          <FolderIcon aria-hidden className="size-3.5 shrink-0" />
        </>
      ) : (
        <FileIcon
          path={path}
          className={cn("ml-4.5 size-3.5 shrink-0", selected && "text-primary")}
        />
      )}
      <span className="truncate">{label}</span>
    </div>
  );
});
