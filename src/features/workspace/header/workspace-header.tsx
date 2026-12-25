import { useNavigate } from "@tanstack/react-router";
import {
  Ellipsis,
  FileArchive,
  Hammer,
  PanelLeft,
  PencilLine,
  Play,
  Square,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Kbd } from "@/components/ui/kbd";
import { Spinner } from "@/components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Project } from "@/domain/project";
import { serverPlan } from "@/domain/server-plan";
import { BUILD_LABEL, SOFTWARE } from "@/domain/software";
import { buildCurrentProject } from "@/stores/flows/build";
import { askDeleteProject, askRenameProject, exportProject } from "@/stores/flows/project";
import { testPlugin } from "@/stores/flows/test-server";
import { stopRun, useRun } from "@/stores/run";
import { ProjectSwitcher } from "./project-switcher";

export function WorkspaceHeader({
  project,
  filesOpen,
  onToggleFiles,
}: {
  project: Project;
  filesOpen: boolean;
  onToggleFiles: () => void;
}) {
  return (
    <header className="flex h-13 shrink-0 items-center gap-2 border-b px-3">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={filesOpen ? "Dateien ausblenden" : "Dateien einblenden"}
        aria-pressed={filesOpen}
        onClick={onToggleFiles}
      >
        <PanelLeft />
      </Button>
      <ProjectSwitcher project={project} />
      <Badge variant="secondary" className="shrink-0">
        {project.sw} {project.ver}
      </Badge>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <RunActions project={project} />
        <ProjectMenu project={project} />
      </div>
    </header>
  );
}

function RunActions({ project }: { project: Project }) {
  const navigate = useNavigate();
  const active = useRun((s) => s.active);

  if (active)
    return (
      <>
        <span className="flex items-center gap-2 text-muted-foreground text-sm" aria-live="polite">
          <Spinner />
          <span className="hidden truncate lg:inline">
            {active.projectId === project.id ? active.label : "Anderes Projekt in Arbeit"}
          </span>
        </span>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button size="sm" variant="destructive" onClick={() => void stopRun()}>
              <Square className="fill-current" />
              Stoppen
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            Abbrechen <Kbd>Strg .</Kbd>
          </TooltipContent>
        </Tooltip>
      </>
    );

  const test = () => {
    void testPlugin();
    if (serverPlan(project).ok) void navigate({ to: "/server" });
  };

  return (
    <>
      <Button size="sm" variant="outline" onClick={test}>
        <Play />
        Testen
      </Button>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button size="sm" onClick={() => void buildCurrentProject()}>
            <Hammer />
            {BUILD_LABEL[SOFTWARE[project.sw].output]}
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          Prüfen und bauen <Kbd>Strg B</Kbd>
        </TooltipContent>
      </Tooltip>
    </>
  );
}

function ProjectMenu({ project: { id } }: { project: Project }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Projektmenü">
          <Ellipsis />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem onSelect={() => void askRenameProject(id)}>
          <PencilLine />
          Umbenennen
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void exportProject(id)}>
          <FileArchive />
          Als ZIP exportieren
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => void askDeleteProject(id)}>
          <Trash2 />
          Projekt löschen
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
