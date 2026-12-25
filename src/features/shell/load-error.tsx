import { DatabaseZap } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { confirm } from "@/stores/dialogs";
import { startFresh, usePersistence } from "@/stores/persistence";

/** Unlesbare Daten: nichts überschreiben, bevor der Nutzer entschieden hat. */
export function LoadError() {
  const message = usePersistence((s) => s.message);

  const reset = async () => {
    const sure = await confirm({
      title: "Neu anfangen?",
      body: "Die unlesbaren Daten werden durch ein leeres BlockForge ersetzt.",
      confirmLabel: "Neu anfangen",
      danger: true,
    });
    if (sure) await startFresh();
  };

  return (
    <Empty className="h-full">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <DatabaseZap className="text-destructive" />
        </EmptyMedia>
        <EmptyTitle>Deine Projekte sind gerade nicht lesbar</EmptyTitle>
        <EmptyDescription data-selectable>{message}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex-row justify-center">
        <Button onClick={() => window.location.reload()}>Erneut versuchen</Button>
        <Button variant="outline" onClick={() => void reset()}>
          Neu anfangen
        </Button>
      </EmptyContent>
    </Empty>
  );
}
