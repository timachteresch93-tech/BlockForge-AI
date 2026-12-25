import { Link } from "@tanstack/react-router";
import { Page } from "@/components/page";
import { AiSetupCard } from "./ai-setup-card";
import { IdeaInput } from "./idea-input";
import { ProjectList } from "./project-list";
import { TemplateList } from "./template-list";
import { ZipDropZone } from "./zip-drop-zone";

export function HomePage() {
  return (
    <ZipDropZone>
      <Page className="relative">
        <Backdrop />
        {/* Container-Abfragen, weil sie im Gegensatz zu md: und xl: mit der Skalierung mitgehen */}
        <div className="@container relative space-y-10">
          <header className="mx-auto max-w-3xl animate-in fade-in slide-in-from-bottom-2 pt-6 duration-300">
            <h1 className="text-center font-semibold text-3xl tracking-tight">
              Was möchtest du heute bauen?
            </h1>
            <p className="mt-2 mb-6 text-center text-muted-foreground text-sm">
              Beschreibe dein Plugin oder deine Mod in eigenen Worten.{" "}
              <Link to="/guide" className="text-primary underline-offset-4 hover:underline">
                So funktioniert’s
              </Link>
            </p>
            <IdeaInput />
            <AiSetupCard />
          </header>
          <ProjectList />
          <TemplateList />
        </div>
      </Page>
    </ZipDropZone>
  );
}

/** Blockraster mit Farbschimmer, läuft nach außen aus. */
function Backdrop() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-0 h-96 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]"
    >
      <div className="absolute inset-0 bg-[linear-gradient(var(--border)_1px,transparent_1px),linear-gradient(90deg,var(--border)_1px,transparent_1px)] bg-size-[2.5rem_2.5rem] opacity-50" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,var(--primary),transparent_65%)] opacity-15" />
    </div>
  );
}
