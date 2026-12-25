import { type ReactNode, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { checkSetting } from "@/domain/settings";
import { setEngine, testAi, useAi } from "@/stores/ai";
import { getSettings, setSetting, useSettings } from "@/stores/settings";
import { Row, Section, SelectControl } from "./rows";
import { useDraft } from "./use-draft";

function AddressRow() {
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

/** Eingebaute KI oder ein selbst betriebenes Ollama. */
export function AiSource({ trigger }: { trigger: ReactNode }) {
  const id = useId();
  const engine = useSettings((s) => s.engine);
  return (
    <Collapsible defaultOpen={engine === "extern"}>
      <CollapsibleTrigger asChild>{trigger}</CollapsibleTrigger>
      <CollapsibleContent className="pt-2">
        <Section>
          <Row
            label="Quelle der KI"
            description="Ein eigenes Ollama nur wählen, wenn du es schon selbst betreibst."
            htmlFor={id}
          >
            <SelectControl
              id={id}
              value={engine}
              options={[
                { value: "eigen", label: "In BlockForge eingebaut" },
                { value: "extern", label: "Eigenes Ollama" },
              ]}
              onChange={(value) => setEngine(value === "extern" ? "extern" : "eigen")}
              className="min-w-56"
            />
          </Row>
          {engine === "extern" && <AddressRow />}
        </Section>
      </CollapsibleContent>
    </Collapsible>
  );
}
