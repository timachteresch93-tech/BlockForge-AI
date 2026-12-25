import { Link } from "@tanstack/react-router";
import { CircleAlert, Cloud, Plug, Power } from "lucide-react";
import type { ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { setEngine, startEngine, useAi } from "@/stores/ai";
import { useSettings } from "@/stores/settings";

/** Fehler der letzten Einrichtung und Hinweise zur Verbindung. */
export function AiNotice() {
  const setupError = useAi((s) => s.setupError);
  const engine = useAi((s) => s.engine);
  const external = useSettings((s) => s.engine === "extern");
  const stopped = engine.installed && ["off", "error"].includes(engine.state);

  return (
    <>
      {setupError && (
        <Alert variant="destructive" className="mb-4 border-destructive/40" data-selectable>
          <CircleAlert />
          <AlertTitle>Einrichtung nicht abgeschlossen</AlertTitle>
          <AlertDescription className="wrap-anywhere">{setupError}</AlertDescription>
        </Alert>
      )}
      <Notice
        icon={<Cloud />}
        title="Oder nimm Claude"
        actions={
          <>
            <Button size="sm" variant="outline" onClick={() => void setEngine("claude-api")}>
              Mit API-Schlüssel
            </Button>
            <Button size="sm" variant="outline" onClick={() => void setEngine("claude-cli")}>
              Mit Claude Code
            </Button>
          </>
        }
      >
        Viel stärker und ohne Grafikkarte. Claude testet deine Mods sogar selbst in Minecraft.
        Braucht Internet und ein Konto bei Anthropic und kostet Geld.
      </Notice>
      {external && <ExternalNotice />}
      {!external && stopped && !setupError && (
        <Notice
          icon={<Power />}
          title="Die KI ist ausgeschaltet"
          actions={
            <Button size="sm" variant="outline" onClick={() => void startEngine()}>
              KI starten
            </Button>
          }
        >
          {engine.text || "Starte sie, um zu sehen, welche Modelle schon geladen sind."}
        </Notice>
      )}
    </>
  );
}

function ExternalNotice() {
  const url = useSettings((s) => s.url);
  const reachable = useAi((s) => s.reachable);
  return (
    <Notice
      icon={<Plug />}
      title={reachable ? "Verbunden mit deinem Ollama" : "Dein Ollama antwortet nicht"}
      actions={
        <Button size="sm" variant="outline" onClick={() => void setEngine("eigen")}>
          Eingebaute KI nutzen
        </Button>
      }
    >
      Adresse: <span className="font-mono text-xs">{url}</span>
      {!reachable && (
        <>
          <br />
          Starte Ollama oder ändere die Adresse in den{" "}
          <Link to="/settings" search={{ tab: "ki" }}>
            Einstellungen
          </Link>
          .
        </>
      )}
    </Notice>
  );
}

function Notice({
  icon,
  title,
  actions,
  children,
}: {
  icon: ReactNode;
  title: string;
  actions: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3 text-sm">
      <span className="text-muted-foreground [&_svg]:size-4">{icon}</span>
      <div className="min-w-60 flex-1">
        <p className="font-medium">{title}</p>
        <p className="wrap-anywhere text-muted-foreground [&_a]:underline [&_a]:underline-offset-4">
          {children}
        </p>
      </div>
      <div className="flex gap-1">{actions}</div>
    </div>
  );
}
