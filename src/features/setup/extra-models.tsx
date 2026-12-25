import { Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { formatSize } from "@/domain/format";
import type { AiModel } from "@/lib/host";
import { askDeleteModel } from "@/stores/flows/data";
import { ModelLogo } from "./model-logo";

/** Modelle auf dem PC, die nicht zur festen Auswahl gehören. */
export function ExtraModels({
  models,
  active,
  onUse,
}: {
  models: AiModel[];
  active: string | null;
  onUse: (model: string) => void;
}) {
  if (!models.length) return null;
  return (
    <section aria-labelledby="weitere-modelle" className="mt-8">
      <h2 id="weitere-modelle" className="font-semibold">
        Weitere Modelle auf deinem PC
      </h2>
      <p className="mb-3 text-muted-foreground text-sm">
        Nicht mit BlockForge getestet, die Ergebnisse können schlechter sein.
      </p>
      <ItemGroup className="gap-2">
        {models.map(({ name, size }) => (
          <Item
            key={name}
            role="listitem"
            variant="outline"
            size="sm"
            className="flex-nowrap rounded-xl bg-card"
          >
            <ItemMedia>
              <ModelLogo model={name} className="size-5" />
            </ItemMedia>
            <ItemContent className="min-w-0 gap-0">
              <ItemTitle className="block max-w-full truncate font-mono text-xs" title={name}>
                {name}
              </ItemTitle>
              <ItemDescription className="text-xs">{formatSize(size)}</ItemDescription>
            </ItemContent>
            <ItemActions className="shrink-0">
              {name === active ? (
                <Badge variant="secondary">Wird benutzt</Badge>
              ) : (
                <>
                  <Button size="sm" variant="outline" onClick={() => onUse(name)}>
                    Verwenden
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    className="text-muted-foreground hover:text-destructive"
                    aria-label={`${name} löschen`}
                    onClick={() => void askDeleteModel(name)}
                  >
                    <Trash2 />
                  </Button>
                </>
              )}
            </ItemActions>
          </Item>
        ))}
      </ItemGroup>
    </section>
  );
}
