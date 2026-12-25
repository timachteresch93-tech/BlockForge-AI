import { RotateCcw } from "lucide-react";
import { DiffView } from "@/components/diff-view";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDateTime } from "@/domain/format";
import type { Project, Snapshot } from "@/domain/project";
import { askRestoreSnapshot } from "@/stores/flows/project";

export function CompareDialog({
  project,
  snapshot,
  onClose,
}: {
  project: Project;
  snapshot: Snapshot;
  onClose: () => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[85vh] flex-col gap-4 sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>Stand #{snapshot.n} im Vergleich zu jetzt</DialogTitle>
          <DialogDescription>
            „{snapshot.label}“ vom {formatDateTime(snapshot.ts)}. Grün ist seitdem dazugekommen, Rot
            wurde entfernt.
          </DialogDescription>
        </DialogHeader>
        <div className="-mx-6 min-h-0 flex-1 overflow-y-auto px-6">
          <DiffView before={snapshot.files} after={project.files} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Schließen
          </Button>
          <Button
            onClick={() => {
              onClose();
              void askRestoreSnapshot(project.id, snapshot.id);
            }}
          >
            <RotateCcw />
            Wiederherstellen
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
