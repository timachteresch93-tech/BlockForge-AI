import { useNavigate } from "@tanstack/react-router";
import { File, FolderKanban, Settings } from "lucide-react";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { SETTINGS_TAB_IDS, SETTINGS_TABS } from "@/features/settings/tabs";
import { openProject, selectFile, useCurrentProject, useProjects } from "@/stores/projects";
import { FOOTER_NAV, MAIN_NAV, PROJECT_NAV } from "./navigation";

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Suchen"
      description="Seite, Projekt, Datei oder Einstellung öffnen"
    >
      <Command>
        <CommandInput placeholder="Seite, Projekt oder Datei" />
        <CommandList>
          <CommandEmpty>Nichts gefunden.</CommandEmpty>
          {open && <Entries close={() => onOpenChange(false)} />}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}

function Entries({ close }: { close: () => void }) {
  const navigate = useNavigate();
  const projects = useProjects((s) => s.projects);
  const current = useCurrentProject();
  const pages = [...MAIN_NAV, ...(current ? PROJECT_NAV : []), ...FOOTER_NAV];

  const select = (action: () => void) => () => {
    close();
    action();
  };

  return (
    <>
      <CommandGroup heading="Seiten">
        {pages.map(({ to, label, icon: Icon }) => (
          <CommandItem key={to} onSelect={select(() => void navigate({ to }))}>
            <Icon />
            {label}
          </CommandItem>
        ))}
      </CommandGroup>
      {projects.length > 0 && (
        <CommandGroup heading="Projekte">
          {projects.map((project) => (
            <CommandItem
              key={project.id}
              value={`${project.name} ${project.id}`}
              onSelect={select(() => {
                if (openProject(project.id)) void navigate({ to: "/workspace" });
              })}
            >
              <FolderKanban />
              {project.name}
              <span className="ml-auto text-muted-foreground text-xs">
                {project.sw} {project.ver}
              </span>
            </CommandItem>
          ))}
        </CommandGroup>
      )}
      {current && (
        <CommandGroup heading={`Dateien in ${current.name}`}>
          {Object.keys(current.files).map((path) => (
            <CommandItem
              key={path}
              onSelect={select(() => {
                selectFile(path);
                void navigate({ to: "/workspace" });
              })}
            >
              <File />
              <span className="truncate font-mono text-xs">{path}</span>
            </CommandItem>
          ))}
        </CommandGroup>
      )}
      <CommandGroup heading="Einstellungen">
        {SETTINGS_TAB_IDS.map((tab) => (
          <CommandItem
            key={tab}
            value={`Einstellungen ${SETTINGS_TABS[tab]}`}
            onSelect={select(() => void navigate({ to: "/settings", search: { tab } }))}
          >
            <Settings />
            {SETTINGS_TABS[tab]}
          </CommandItem>
        ))}
      </CommandGroup>
    </>
  );
}
