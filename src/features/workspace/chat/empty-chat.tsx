import icon from "@/assets/icon.png";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import type { Project } from "@/domain/project";
import { SOFTWARE } from "@/domain/software";
import { FEATURE_IDS, FEATURES } from "@/domain/templates";
import { requestFeature } from "@/stores/flows/chat";
import { useIsRunning } from "@/stores/run";
import { useSettings } from "@/stores/settings";

export function EmptyChat({ project }: { project: Project }) {
  const demo = useSettings((s) => s.aiMode === "demo");
  const running = useIsRunning();
  return (
    <Empty className="p-6">
      <EmptyHeader>
        <EmptyMedia>
          <img src={icon} alt="" className="size-12" />
        </EmptyMedia>
        <EmptyTitle>Was soll {project.name} können?</EmptyTitle>
        <EmptyDescription>
          {demo
            ? "Ohne KI kommen Bausteine aus festen Vorlagen. Für freie Wünsche richtest du die KI mit einem Klick ein."
            : "Beschreibe Befehle, Menüs oder Spielmechaniken in deinen Worten."}
        </EmptyDescription>
      </EmptyHeader>
      {SOFTWARE[project.sw].family === "bukkit" && (
        <EmptyContent className="flex-row flex-wrap justify-center gap-2">
          {FEATURE_IDS.map((id) => (
            <Button
              key={id}
              variant="outline"
              size="sm"
              className="rounded-full px-3"
              disabled={running}
              onClick={() => void requestFeature(id)}
            >
              {FEATURES[id].label}
            </Button>
          ))}
        </EmptyContent>
      )}
    </Empty>
  );
}
