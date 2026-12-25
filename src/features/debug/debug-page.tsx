import { NoProject } from "@/components/no-project";
import { Page } from "@/components/page";
import { useCurrentProject } from "@/stores/projects";
import { LogInput } from "./log-input";
import { LogResult } from "./log-result";
import { ProjectCheck } from "./project-check";

export function DebugPage() {
  const project = useCurrentProject();
  if (!project) return <NoProject />;
  return (
    <Page title="Fehlerbehebung" description={`Finde heraus, warum „${project.name}“ nicht läuft.`}>
      <div className="flex flex-col gap-4">
        <LogInput projectId={project.id} />
        <LogResult project={project} />
        <ProjectCheck project={project} />
      </div>
    </Page>
  );
}
