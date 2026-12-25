import { NoProject } from "@/components/no-project";
import { Page } from "@/components/page";
import type { Project } from "@/domain/project";
import { type ServerPlan, serverPlan } from "@/domain/server-plan";
import { inApp } from "@/lib/host";
import { useCurrentProject } from "@/stores/projects";
import { useForeignServer, useServer } from "@/stores/server";
import { JoinGuide } from "./join-guide";
import { PluginCommands } from "./plugin-commands";
import { ProblemAlert } from "./problem-alert";
import { ServerConsole } from "./server-console";
import { ServerFiles } from "./server-files";
import { ServerTools } from "./server-tools";
import { StatusCard } from "./status-card";

export function ServerPage() {
  const project = useCurrentProject();
  if (!project) return <NoProject />;

  const plan = serverPlan(project);
  return (
    <Page
      title="Testserver"
      description={plan.ok ? `${project.name} auf ${plan.name}` : project.name}
    >
      {!plan.ok ? (
        <ServerFiles software={project.sw} reason={plan.error} />
      ) : !inApp ? (
        <ServerFiles
          software={project.sw}
          reason="Der echte Testserver läuft nur in der Windows-App. Hier im Browser kannst du die Dateien für deinen eigenen Server herunterladen."
        />
      ) : (
        <TestServer project={project} plan={plan} />
      )}
    </Page>
  );
}

function TestServer({ project, plan }: { project: Project; plan: ServerPlan & { ok: true } }) {
  const running = useServer((s) => s.state === "on");
  const foreign = useForeignServer(project.id);
  const isProxy = plan.kind === "velocity";
  return (
    <div className="flex flex-col gap-4">
      <StatusCard plan={plan} projectId={project.id} />
      {!foreign && <ProblemAlert />}
      {running && !foreign && !isProxy && <JoinGuide plan={plan} />}
      <ServerConsole example={isProxy ? "velocity plugins" : "help"} />
      <ServerTools projectId={project.id} plan={plan} />
      <PluginCommands files={project.files} />
    </div>
  );
}
