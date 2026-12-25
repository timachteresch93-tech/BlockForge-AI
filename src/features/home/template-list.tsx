import { useNavigate } from "@tanstack/react-router";
import { Coins, House, type LucideIcon, Store, Swords } from "lucide-react";
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { FEATURES, type FeatureId } from "@/domain/templates";
import { startTemplate } from "@/stores/flows/project";

const TEMPLATES: { id: FeatureId; icon: LucideIcon; description: string }[] = [
  { id: "homes", icon: House, description: "/sethome, /home und /homes" },
  { id: "shop", icon: Store, description: "Menü mit Preisen und Währung" },
  { id: "minigame", icon: Swords, description: "Arena, der letzte Spieler gewinnt" },
  { id: "economy", icon: Coins, description: "/balance und /pay" },
];

export function TemplateList() {
  const navigate = useNavigate();
  return (
    <section aria-labelledby="vorlagen">
      <h2 id="vorlagen" className="font-semibold">
        Vorlagen
      </h2>
      <p className="mb-3 text-muted-foreground text-sm">
        Fertige Plugins, die sofort funktionieren. Du kannst sie danach anpassen.
      </p>
      <div className="grid gap-3 @md:grid-cols-2 @4xl:grid-cols-4">
        {TEMPLATES.map(({ id, icon: Icon, description }) => (
          <Item
            key={id}
            asChild
            variant="outline"
            size="sm"
            className="flex-nowrap rounded-xl bg-card text-left shadow-xs hover:border-primary/40"
          >
            <button
              type="button"
              onClick={() => {
                startTemplate(id);
                void navigate({ to: "/workspace" });
              }}
            >
              <ItemMedia className="size-9 rounded-lg bg-primary/10 text-primary">
                <Icon className="size-4" />
              </ItemMedia>
              <ItemContent className="min-w-0 gap-0.5">
                <ItemTitle>{FEATURES[id].label}</ItemTitle>
                <ItemDescription className="text-xs">{description}</ItemDescription>
              </ItemContent>
            </button>
          </Item>
        ))}
      </div>
    </section>
  );
}
