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
import { useUpdater } from "./updater";

/** Hinweis in der Seitenleiste, sobald eine neue Version bereitsteht. */
export function UpdateCard() {
  const { status, update, progress, error, install } = useUpdater();
  const [open, setOpen] = useState(false);
  if (!update) return null;
  const installing = status === "installing";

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
          {error && <p className="text-destructive text-sm">{error}</p>}
          {installing && <Progress value={progress} aria-label="Fortschritt des Updates" />}
          <DialogFooter>
            <Button variant="outline" disabled={installing} onClick={() => setOpen(false)}>
              Später
            </Button>
            <Button disabled={installing} onClick={() => void install()}>
              {installing ? `Wird geladen, ${progress} %` : "Jetzt aktualisieren"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SidebarMenu>
  );
}
