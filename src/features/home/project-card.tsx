import { useNavigate } from "@tanstack/react-router";
import { formatDistanceToNow } from "date-fns";
import { de } from "date-fns/locale";
import { Ellipsis, FolderArchive, FolderOpen, Pencil, Trash2 } from "lucide-react";
import { SoftwareLogo } from "@/components/software-logo";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatDateTime } from "@/domain/format";
import type { Project } from "@/domain/project";
import { askDeleteProject, askRenameProject, exportProject } from "@/stores/flows/project";
import { openProject } from "@/stores/projects";

export function ProjectCard({ project }: { project: Project }) {
  const { id, name, sw, ver, updated } = project;
  const navigate = useNavigate();
  const open = () => {
    if (openProject(id)) void navigate({ to: "/workspace" });
  };

  return (
    <li className="group relative flex items-center gap-3 rounded-xl border bg-card p-3 shadow-xs transition-colors focus-within:border-primary/40 hover:border-primary/40">
      <button
        type="button"
        aria-label={`${name} öffnen`}
        onClick={open}
        className="absolute inset-0 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      />
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
        <SoftwareLogo software={sw} className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-sm" title={name}>
          {name}
        </p>
        <p className="truncate text-muted-foreground text-xs">
          {sw} {ver}
          <span aria-hidden> · </span>
          <time dateTime={new Date(updated).toISOString()} title={formatDateTime(updated)}>
            {formatDistanceToNow(updated, { addSuffix: true, locale: de })}
          </time>
        </p>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            className="relative text-muted-foreground"
            aria-label={`Aktionen für ${name}`}
          >
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem onSelect={open}>
            <FolderOpen />
            Öffnen
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void askRenameProject(id)}>
            <Pencil />
            Umbenennen
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void exportProject(id)}>
            <FolderArchive />
            ZIP exportieren
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => void askDeleteProject(id)}>
            <Trash2 />
            Löschen
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}
