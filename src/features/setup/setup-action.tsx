import { Link } from "@tanstack/react-router";
import { ArrowRight, Download, Play, Plug } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { formatGb } from "@/domain/format";
import { ENGINE_GB, findModel, modelName } from "@/domain/models";
import { activateModel, disableAi, setupAi, testAi, useAi } from "@/stores/ai";
import { useSettings } from "@/stores/settings";
import type { ModelState } from "./model-card";

type Props = {
  model: string;
  state: ModelState;
  /** Die KI läuft schon mit irgendeinem Modell */
  ready: boolean;
  /** Der Download dieses Modells wurde vorhin angehalten */
  paused: boolean;
};

/** Fußzeile mit dem nächsten sinnvollen Schritt für das gewählte Modell. */
export function SetupAction(props: Props) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border bg-card p-4 shadow-xs">
      <div className="min-w-60 flex-1 text-sm">
        <p className="font-medium">{modelName(props.model)}</p>
        <Details {...props} />
      </div>
      {!props.ready && (
        <Button asChild variant="ghost" className="text-muted-foreground">
          <Link to="/" onClick={disableAi}>
            Ohne KI weiter
          </Link>
        </Button>
      )}
      <MainButton {...props} />
    </div>
  );
}

function Details({ model, state }: Props) {
  const external = useSettings((s) => s.engine === "extern");
  const installed = useAi((s) => s.engine.installed);
  const reachable = useAi((s) => s.reachable);

  const text = () => {
    if (state === "active") return "Läuft komplett auf deinem PC, ohne Konto und ohne Kosten.";
    if (state === "loaded") return "Schon geladen, du kannst sofort wechseln.";
    if (external && !reachable) return "Dafür muss dein Ollama laufen.";
    if (installed && !reachable) return "Was schon geladen ist, wird nicht noch einmal geladen.";
    const engine = external || installed ? 0 : ENGINE_GB;
    const size = formatGb((findModel(model)?.gb ?? 0) + engine);
    return `Download: ${size}${engine ? " mit dem KI-Programm Ollama" : ""}. Du kannst jederzeit anhalten.`;
  };
  return <p className="text-muted-foreground">{text()}</p>;
}

function MainButton({ model, state, ready, paused }: Props) {
  const external = useSettings((s) => s.engine === "extern");
  const starting = useAi((s) => s.engine.state === "work");
  const reachable = useAi((s) => s.reachable);
  const installed = useAi((s) => s.engine.installed);

  if (!external && starting)
    return (
      <Button size="lg" disabled>
        <Spinner />
        KI startet
      </Button>
    );
  if (state === "active")
    return (
      <Button asChild size="lg">
        <Link to="/">
          Los geht’s
          <ArrowRight />
        </Link>
      </Button>
    );
  if (state === "loaded")
    return (
      <Button size="lg" onClick={() => activateModel(model)}>
        {modelName(model)} benutzen
      </Button>
    );
  if (external && !reachable)
    return (
      <Button size="lg" onClick={() => void testAi()}>
        <Plug />
        Verbindung prüfen
      </Button>
    );

  const label = () => {
    if (paused) return "Download fortsetzen";
    if (installed && !reachable) return `${modelName(model)} einrichten`;
    return ready ? `${modelName(model)} herunterladen` : "Herunterladen und loslegen";
  };
  return (
    <Button size="lg" onClick={() => void setupAi(model)}>
      {paused ? <Play /> : <Download />}
      {label()}
    </Button>
  );
}
