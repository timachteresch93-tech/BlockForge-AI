import { FolderOpen, Globe, List, UserCog } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ServerPlan } from "@/domain/server-plan";
import { host, toHostError } from "@/lib/host";
import { prompt } from "@/stores/dialogs";
import { askResetWorld } from "@/stores/flows/test-server";
import { makeOperator, sendCommand, useForeignServer, useServer } from "@/stores/server";
import { getSettings } from "@/stores/settings";

async function askOperator() {
  const name = await prompt({
    title: "Operator werden",
    value: getSettings().mcName,
    hint: "Dein Minecraft-Name. Danach darfst du auf dem Testserver alle Befehle benutzen.",
    confirmLabel: "Zum Operator machen",
  });
  if (name) makeOperator(name);
}

const openFolder = (projectId: string) =>
  host.openServerFolder(projectId).catch((error) => toast.error(toHostError(error).message));

export function ServerTools({
  projectId,
  plan: { kind },
}: {
  projectId: string;
  plan: ServerPlan & { ok: true };
}) {
  const foreign = useForeignServer(projectId);
  const running = useServer((s) => s.state === "on") && !foreign;
  const isProxy = kind === "velocity";
  const listsPlugins = ["paper", "purpur", "folia"].includes(kind);
  return (
    <div className="flex flex-wrap gap-2">
      {running && !isProxy && (
        <Button variant="outline" onClick={() => void askOperator()}>
          <UserCog />
          Mich zum Operator machen
        </Button>
      )}
      {running && listsPlugins && (
        <Button variant="outline" onClick={() => void sendCommand("plugins")}>
          <List />
          Geladene Plugins
        </Button>
      )}
      <Button variant="outline" onClick={() => void openFolder(projectId)}>
        <FolderOpen />
        Serverordner öffnen
      </Button>
      {!isProxy && (
        <Button variant="outline" onClick={() => void askResetWorld(projectId)}>
          <Globe />
          Testwelt löschen
        </Button>
      )}
    </div>
  );
}
