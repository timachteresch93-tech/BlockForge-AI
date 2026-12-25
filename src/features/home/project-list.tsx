import { useAutoAnimate } from "@formkit/auto-animate/react";
import { Link } from "@tanstack/react-router";
import { CirclePlus, FolderKanban, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { useProjects } from "@/stores/projects";
import { useSettings } from "@/stores/settings";
import { ProjectCard } from "./project-card";

/** So viele Projekte sind ohne „Alle anzeigen“ zu sehen. Ab dann gibt es auch die Suche. */
const PREVIEW = 6;

export function ProjectList() {
  const projects = useProjects((s) => s.projects);
  const motion = useSettings((s) => s.motion);
  const [query, setQuery] = useState("");
  const [all, setAll] = useState(false);
  const [list, enableAnimation] = useAutoAnimate<HTMLUListElement>({ duration: 180 });
  useEffect(() => enableAnimation(motion), [enableAnimation, motion]);

  const many = projects.length > PREVIEW;
  const search = many ? query.trim().toLowerCase() : "";
  const found = projects
    .filter((p) => `${p.name} ${p.sw} ${p.ver}`.toLowerCase().includes(search))
    .sort((a, b) => b.updated - a.updated);
  const visible = all || search ? found : found.slice(0, PREVIEW);

  return (
    <section aria-labelledby="projekte">
      <div className="mb-3 flex min-h-9 items-center gap-2">
        <h2 id="projekte" className="mr-auto font-semibold">
          Deine Projekte
          {many && (
            <span className="ml-2 font-normal text-muted-foreground text-sm">
              {projects.length}
            </span>
          )}
        </h2>
        {many && (
          <InputGroup className="h-8 w-56">
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              aria-label="Projekte durchsuchen"
              placeholder="Projekt suchen"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </InputGroup>
        )}
        <Button asChild variant="ghost" size="sm">
          <Link to="/new">
            <CirclePlus />
            Neues Projekt
          </Link>
        </Button>
      </div>
      {projects.length === 0 ? (
        <NoProjects />
      ) : (
        <ul ref={list} className="grid gap-3 @2xl:grid-cols-2 @4xl:grid-cols-3">
          {visible.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </ul>
      )}
      {search && found.length === 0 && (
        <p role="status" className="py-6 text-center text-muted-foreground text-sm">
          Kein Projekt passt zu „{query.trim()}“.
        </p>
      )}
      {many && !search && (
        <div className="mt-3 text-center">
          <Button variant="ghost" size="sm" aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? "Weniger anzeigen" : `Alle ${projects.length} anzeigen`}
          </Button>
        </div>
      )}
    </section>
  );
}

function NoProjects() {
  return (
    <Empty className="gap-0 rounded-xl border p-6">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FolderKanban className="text-muted-foreground" />
        </EmptyMedia>
        <EmptyTitle className="text-base">Noch keine Projekte</EmptyTitle>
        <EmptyDescription>
          Starte oben mit deiner Idee oder nimm eine Vorlage. Ein ZIP kannst du einfach auf die
          Seite ziehen.
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
