import { Copy } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { type ServerPlan, serverAddress } from "@/domain/server-plan";
import { copyText } from "@/lib/copy-text";
import { useSettings } from "@/stores/settings";

function Step({ number, children }: { number: number; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/15 font-medium text-primary text-xs">
        {number}
      </span>
      <div className="min-w-0 pt-0.5 text-pretty">{children}</div>
    </li>
  );
}

export function JoinGuide({ plan: { ver, mod } }: { plan: ServerPlan & { ok: true } }) {
  const address = useSettings((s) => serverAddress(s.srvPort));
  return (
    <Card className="gap-4 px-5 py-5">
      <h2 className="font-medium">So trittst du bei</h2>
      <ol className="flex flex-col gap-3">
        <Step number={1}>
          Starte Minecraft Java {ver}
          {mod && ` mit ${mod}`}.
          {mod && (
            <span className="block text-muted-foreground">
              Enthält deine Mod Blöcke, Items oder Menüs? Dann lege die JAR auch in den Ordner
              „mods“ von deinem Spiel.
            </span>
          )}
        </Step>
        <Step number={2}>Klicke auf „Mehrspieler“ und dann auf „Direkte Verbindung“.</Step>
        <Step number={3}>
          Gib diese Adresse ein:
          <Button
            variant="outline"
            size="sm"
            className="ml-2 font-mono"
            aria-label={`Adresse ${address} kopieren`}
            onClick={() => void copyText(address, "Adresse kopiert")}
          >
            {address}
            <Copy className="text-muted-foreground" />
          </Button>
        </Step>
      </ol>
    </Card>
  );
}
