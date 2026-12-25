import { Download, FolderOpen, Package } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatSize } from "@/domain/format";
import { type PluginCommand, type ShopItem, shopItems, ymlCommands } from "@/domain/plugin-info";
import type { Project } from "@/domain/project";
import { openArtifact } from "@/stores/flows/build";
import { useRunView } from "@/stores/run";

export function PreviewTab({ project: { id, files } }: { project: Project }) {
  const commands = ymlCommands(files);
  const items = shopItems(files);
  return (
    <div className="grid h-full grid-cols-[minmax(0,1fr)] content-start gap-6 overflow-y-auto p-4 [scrollbar-width:thin]">
      <Section title="Ergebnis">
        <Result projectId={id} />
      </Section>
      <Section title="Befehle">
        {commands.length ? (
          <ul className="grid gap-2">
            {commands.map((command) => (
              <Command key={command.name} command={command} />
            ))}
          </ul>
        ) : (
          <Hint>In der plugin.yml stehen keine Befehle.</Hint>
        )}
      </Section>
      {items.length > 0 && (
        <Section title="Shop-Menü">
          <Shop items={items} />
          <Hint>So sind die Plätze belegt. Im Spiel siehst du dort die echten Gegenstände.</Hint>
        </Section>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <h3 className="font-medium text-sm">{title}</h3>
      {children}
    </section>
  );
}

const Hint = ({ children }: { children: ReactNode }) => (
  <p className="text-muted-foreground text-xs">{children}</p>
);

function Result({ projectId }: { projectId: string }) {
  const { artifact } = useRunView(projectId);
  if (!artifact) return <Hint>Noch nichts gebaut. Das Ergebnis erscheint nach dem Bauen.</Hint>;
  const kind = artifact.native || artifact.usable ? "Fertig" : "Nur Quellcode";
  return (
    <Item variant="outline" size="sm">
      <ItemMedia variant="icon">
        <Package />
      </ItemMedia>
      <ItemContent className="min-w-32">
        <ItemTitle className="break-all">{artifact.name}</ItemTitle>
        <ItemDescription>
          {kind}, {formatSize(artifact.size)}
        </ItemDescription>
      </ItemContent>
      <ItemActions>
        <Button size="sm" variant="outline" onClick={() => void openArtifact()}>
          {artifact.native ? <FolderOpen /> : <Download />}
          {artifact.native ? "Ordner öffnen" : "Herunterladen"}
        </Button>
      </ItemActions>
    </Item>
  );
}

function Command({ command: { desc, usage, perm } }: { command: PluginCommand }) {
  return (
    <li className="rounded-lg border bg-card px-3 py-2" data-selectable>
      <div className="flex flex-wrap items-center gap-2">
        <code className="font-medium text-primary text-sm">{usage}</code>
        {perm && (
          <Badge variant="secondary" className="max-w-full font-mono font-normal" title="Recht">
            <span className="truncate">{perm}</span>
          </Badge>
        )}
      </div>
      {desc && <p className="mt-0.5 text-muted-foreground text-xs">{desc}</p>}
    </li>
  );
}

const SLOTS = Array.from({ length: 27 }, (_, slot) => slot);
const readable = (name: string) =>
  name
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
/** IRON_INGOT → II, DIAMOND → Di */
const short = (name: string) =>
  name.includes("_")
    ? name
        .split("_")
        .map((word) => word.charAt(0))
        .join("")
        .slice(0, 2)
    : readable(name).slice(0, 2);

function Shop({ items }: { items: ShopItem[] }) {
  return (
    <div className="grid max-w-md grid-cols-9 gap-1 rounded-lg border bg-card p-2">
      {SLOTS.map((slot) => {
        const item = items[slot];
        if (!item)
          return <div key={slot} aria-hidden className="aspect-square rounded-sm bg-muted/60" />;
        const label = `${readable(item.name)}, Preis ${item.price}`;
        return (
          <Tooltip key={slot}>
            <TooltipTrigger
              aria-label={label}
              className="flex aspect-square cursor-default items-center justify-center rounded-sm border border-primary/30 bg-primary/10 font-medium text-primary text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {short(item.name)}
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
}
