import { Save } from "lucide-react";
import { useState } from "react";
import { NoProject } from "@/components/no-project";
import { Page } from "@/components/page";
import { Button } from "@/components/ui/button";
import { saveSnapshot } from "@/stores/flows/project";
import { useCurrentProject } from "@/stores/projects";
import { useSettings } from "@/stores/settings";
import { CompareDialog } from "./compare-dialog";
import { SnapshotTable } from "./snapshot-table";

export function HistoryPage() {
  const project = useCurrentProject();
  const maxSnap = useSettings((s) => s.maxSnap);
  const [comparedId, setComparedId] = useState<string | null>(null);
  if (!project) return <NoProject />;
  const compared = project.history.find((snapshot) => snapshot.id === comparedId);
  return (
    <Page
      title="Verlauf"
      description={`Gespeicherte Stände von „${project.name}“, höchstens ${maxSnap}.`}
      actions={
        <Button onClick={() => void saveSnapshot()}>
          <Save />
          Stand speichern
        </Button>
      }
    >
      <SnapshotTable project={project} onCompare={setComparedId} />
      {compared && (
        <CompareDialog project={project} snapshot={compared} onClose={() => setComparedId(null)} />
      )}
    </Page>
  );
}
