import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ymlCommands } from "@/domain/plugin-info";
import type { Files } from "@/domain/project";
import { copyText } from "@/lib/copy-text";

/** Befehle aus der plugin.yml, zum Ausprobieren im Spiel. */
export function PluginCommands({ files }: { files: Files }) {
  const commands = ymlCommands(files);
  if (!commands.length) return null;
  return (
    <Card className="gap-0 py-0">
      <div className="border-b px-5 py-3">
        <h2 className="font-medium">Befehle in deinem Plugin</h2>
        <p className="text-muted-foreground">Probiere sie im Spiel im Chat aus.</p>
      </div>
      <ul className="divide-y">
        {commands.map(({ name, desc, usage }) => (
          <li key={name} className="flex items-center gap-4 py-2 pr-3 pl-5">
            <code className="shrink-0 font-mono text-primary text-xs">{usage}</code>
            <span className="min-w-0 flex-1 text-muted-foreground">{desc}</span>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={`/${name} kopieren`}
              onClick={() => void copyText(`/${name}`, "Befehl kopiert")}
            >
              <Copy />
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
