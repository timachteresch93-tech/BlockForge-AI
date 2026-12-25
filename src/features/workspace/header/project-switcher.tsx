import { useNavigate } from "@tanstack/react-router";
import { ChevronsUpDown, Plus } from "lucide-react";
import { useState } from "react";
import { SoftwareLogo } from "@/components/software-logo";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { Project } from "@/domain/project";
import { openProject, useProjects } from "@/stores/projects";

export function ProjectSwitcher({ project }: { project: Project }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          role="combobox"
          aria-expanded={open}
          aria-label={`Projekt wechseln, geöffnet: ${project.name}`}
          className="min-w-0 shrink justify-start"
        >
          <SoftwareLogo software={project.sw} className="fill-current" />
          <span className="truncate font-semibold">{project.name}</span>
          <ChevronsUpDown className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-0">
        <ProjectList currentId={project.id} close={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}

function ProjectList({ currentId, close }: { currentId: string; close: () => void }) {
  const projects = useProjects((s) => s.projects);
  const navigate = useNavigate();
  return (
    <Command>
      <CommandInput placeholder="Projekt suchen" />
      <CommandList>
        <CommandEmpty>Kein Projekt gefunden.</CommandEmpty>
        <CommandGroup heading="Projekte">
          {projects.map(({ id, name, sw, ver }) => (
            <CommandItem
              key={id}
              value={`${name} ${sw} ${id}`}
              data-checked={id === currentId}
              onSelect={() => {
                openProject(id);
                close();
              }}
            >
              <SoftwareLogo software={sw} className="fill-current" />
              <span className="min-w-0 flex-1 truncate">{name}</span>
              <span className="shrink-0 text-muted-foreground text-xs">
                {sw} {ver}
              </span>
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup>
          <CommandItem value="Neues Projekt anlegen" onSelect={() => void navigate({ to: "/new" })}>
            <Plus />
            Neues Projekt
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </Command>
  );
}
