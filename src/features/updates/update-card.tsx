import { Download } from "lucide-react";
import { useState } from "react";
import Markdown from "react-markdown";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { useIsRunning } from "@/stores/run";
import { useInstallUpdate, useUpdateCheck } from "./updater";

/** Hinweis in der Seitenleiste, sobald eine neue Version bereitsteht. */
export function UpdateCard() {
  const { data: update } = useUpdateCheck();
  const { mutate: install, isPending: installing, isError, progress } = useInstallUpdate();
  const running = useIsRunning();
  const [open, setOpen] = useState(false);
  if (!update) return null;

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton
          tooltip={`Update auf ${update.version}`}
          onClick={() => setOpen(true)}
          className="bg-primary/10 font-medium text-primary hover:bg-primary/20 hover:text-primary"
        >
          <Download />
          <span>Update auf {update.version}</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
      <Dialog open={open} onOpenChange={(next) => !installing && setOpen(next)}>
        <DialogContent showCloseButton={!installing}>
          <DialogHeader>
            <DialogTitle>Version {update.version} ist da</DialogTitle>
            <DialogDescription>
              Die App startet nach dem Update neu. Deine Projekte bleiben erhalten.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-72 overflow-y-auto text-sm leading-relaxed [&_li]:ml-4 [&_li]:list-disc [&_li]:py-0.5">
            <Markdown>{update.body}</Markdown>
          </div>
          {isError && (
            <p className="text-destructive text-sm">
              Das Update konnte nicht installiert werden. Bitte versuche es erneut.
            </p>
          )}
          {running && !installing && (
            <p className="text-sm text-warning">Warte, bis der laufende Vorgang fertig ist.</p>
          )}
          {installing && <Progress value={progress} aria-label="Fortschritt des Updates" />}
          <DialogFooter>
            <Button variant="outline" disabled={installing} onClick={() => setOpen(false)}>
              Später
            </Button>
            <Button disabled={installing || running} onClick={() => install(update)}>
              {installing ? `Wird geladen, ${progress} %` : "Jetzt aktualisieren"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SidebarMenu>
  );
}
