import { MotionConfig } from "motion/react";
import { NoProject } from "@/components/no-project";
import { useCurrentProject } from "@/stores/projects";
import { useSettings } from "@/stores/settings";
import { WorkspaceLayout } from "./workspace-layout";

export function WorkspacePage() {
  const project = useCurrentProject();
  const motion = useSettings((s) => s.motion);
  if (!project) return <NoProject />;
  return (
    <MotionConfig reducedMotion={motion ? "user" : "always"}>
      <WorkspaceLayout project={project} />
    </MotionConfig>
  );
}
