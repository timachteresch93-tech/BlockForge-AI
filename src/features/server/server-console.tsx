import { LogView } from "@/components/log-view";
import { Card } from "@/components/ui/card";
import { useServer } from "@/stores/server";
import { CommandLine } from "./command-line";

export function ServerConsole({ example }: { example: string }) {
  const lines = useServer((s) => s.log);
  return (
    <Card className="gap-0 py-0">
      <div className="flex items-center justify-between border-b px-5 py-3">
        <h2 className="font-medium">Meldungen</h2>
        {lines.length > 0 && (
          <span className="text-muted-foreground text-xs tabular-nums">
            {lines.length.toLocaleString("de-DE")} {lines.length === 1 ? "Zeile" : "Zeilen"}
          </span>
        )}
      </div>
      <LogView
        lines={lines}
        showTime
        empty="Hier erscheinen die Meldungen des Servers."
        className="h-96"
      />
      <CommandLine example={example} />
    </Card>
  );
}
