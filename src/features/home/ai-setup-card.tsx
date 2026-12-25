import { Link } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Spinner } from "@/components/ui/spinner";
import { usesClaude } from "@/domain/claude";
import { inApp } from "@/lib/host";
import { describeAi, useAi, useAiReady } from "@/stores/ai";
import { useSettings } from "@/stores/settings";

/** Hinweis, solange die KI nicht einsatzbereit ist. */
export function AiSetupCard() {
  const ai = useAi();
  const settings = useSettings();
  const ready = useAiReady() && settings.aiMode === "ollama";
  // Direkt nach dem Start ist der Zustand der KI noch unbekannt
  const unknown = inApp && !ai.info;
  if (ready || unknown) return null;

  const { label, tone } = describeAi(ai, settings);
  const busy = tone === "busy";
  const demo = tone === "off";

  return (
    <Item
      variant="outline"
      className="mt-4 animate-in fade-in slide-in-from-bottom-1 rounded-xl border-primary/30 bg-primary/5"
    >
      <ItemMedia className="size-9 rounded-lg bg-primary/15 text-primary">
        {busy ? <Spinner /> : <Sparkles className="size-4" />}
      </ItemMedia>
      <ItemContent>
        <ItemTitle>{demo ? "Du arbeitest ohne KI" : label}</ItemTitle>
        <ItemDescription>
          {busy
            ? "Du kannst dich inzwischen umsehen."
            : usesClaude(settings)
              ? ai.message
              : "Ein Klick genügt. Ohne KI gibt es nur feste Vorlagen."}
        </ItemDescription>
      </ItemContent>
      <ItemActions>
        <Button asChild variant={busy || demo ? "outline" : "default"}>
          <Link to="/setup">{ai.setup ? "Fortschritt ansehen" : "KI einrichten"}</Link>
        </Button>
      </ItemActions>
    </Item>
  );
}
