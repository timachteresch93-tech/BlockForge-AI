import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { checkSetting, type Settings } from "@/domain/settings";
import { disableAi, setEngine, testAi, useAi } from "@/stores/ai";
import { getSettings, setSetting, useSettings } from "@/stores/settings";
import { Row, SelectControl } from "./rows";
import { useDraft } from "./use-draft";

const SOURCES: { value: Settings["engine"] | "demo"; label: string }[] = [
  { value: "claude-api", label: "Claude mit API-Schlüssel" },
  { value: "claude-cli", label: "Claude Code auf diesem PC" },
  { value: "eigen", label: "Lokale KI" },
  { value: "extern", label: "Eigenes Ollama" },
  { value: "demo", label: "Aus, nur Vorlagen" },
];

const HINTS: Record<(typeof SOURCES)[number]["value"], string> = {
  "claude-api": "Arbeitet im Internet und kostet nach Verbrauch. Kann auch Minecraft bedienen.",
  "claude-cli": "Nutzt das Programm Claude Code mit deiner eigenen Anmeldung.",
  eigen: "Läuft kostenlos auf deinem PC und braucht eine gute Grafikkarte.",
  extern: "Nur wählen, wenn du Ollama schon selbst betreibst.",
  demo: "Ohne KI kannst du nur feste Vorlagen einbauen.",
};

/** Woher die KI kommt. */
export function SourceRow() {
  const id = useId();
  const value = useSettings((s) => (s.aiMode === "demo" ? "demo" : s.engine));
  const change = (next: string) => {
    const source = SOURCES.find((s) => s.value === next)?.value;
    if (source === "demo") disableAi();
    else if (source) void setEngine(source);
  };
  return (
    <Row label="KI" description={HINTS[value]} htmlFor={id}>
      <SelectControl
        id={id}
        value={value}
        options={SOURCES}
        onChange={change}
        className="min-w-60"
      />
    </Row>
  );
}

/** Adresse eines selbst betriebenen Ollama. */
export function AddressRow() {
  const id = useId();
  const [checking, setChecking] = useState(false);
  const stored = useSettings((s) => s.url);
  const message = useAi((s) => s.message);
  const { error, field } = useDraft(stored, (input) => {
    const result = checkSetting("url", input);
    if (!result.ok) return `${result.error}.`;
    if (result.value !== getSettings().url) setSetting("url", result.value);
    return null;
  });
  const test = async () => {
    setChecking(true);
    await testAi();
    setChecking(false);
  };
  return (
    <Row
      label="Adresse"
      description={message || "Verbindung wird geprüft."}
      error={error}
      htmlFor={id}
    >
      <div className="flex gap-2">
        <Input id={id} className="w-56 font-mono text-xs!" spellCheck={false} {...field} />
        <Button variant="outline" disabled={checking || error !== null} onClick={() => void test()}>
          {checking && <Spinner />}
          Prüfen
        </Button>
      </div>
    </Row>
  );
}
