import { Link } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { usesClaude } from "@/domain/claude";
import { modelName } from "@/domain/models";
import { inApp } from "@/lib/host";
import { activateModel, describeAi, useAi } from "@/stores/ai";
import { askRemoveAi } from "@/stores/flows/data";
import { setSetting, useSettings } from "@/stores/settings";
import { AddressRow, SourceRow } from "./ai-source";
import { ClaudeSection } from "./claude-section";
import { NumberRow } from "./input-rows";
import { Row, Section, SelectControl, SelectRow, SwitchRow } from "./rows";
import { useDraft } from "./use-draft";

function ModelRow() {
  const id = useId();
  const settings = useSettings();
  const ai = useAi();
  const { model } = settings;
  const { label } = describeAi(ai, settings);
  return (
    <Row
      label="Modell"
      description={ai.reachable ? ai.message : label}
      htmlFor={ai.models.length ? id : undefined}
    >
      <div className="flex flex-wrap gap-2">
        {ai.models.length > 0 && (
          <SelectControl
            id={id}
            value={model}
            options={[...new Set([model, ...ai.models.map((m) => m.name)])].map((value) => ({
              value,
              label: modelName(value),
            }))}
            onChange={activateModel}
            className="min-w-36"
          />
        )}
        <Button asChild variant={ai.models.length ? "outline" : "default"}>
          <Link to="/setup">
            <Sparkles />
            {ai.models.length ? "Weitere KI laden" : "KI einrichten"}
          </Link>
        </Button>
      </div>
    </Row>
  );
}

const MAX_INSTRUCTIONS = 2000;

function InstructionsRow() {
  const id = useId();
  const stored = useSettings((s) => s.instructions);
  const { field } = useDraft(stored, (text) => {
    setSetting("instructions", text);
    return null;
  });
  return (
    <Field className="gap-2 px-5 py-4">
      <FieldLabel htmlFor={id}>Eigene Anweisungen</FieldLabel>
      <FieldDescription>Das beachtet die KI bei jeder Nachricht.</FieldDescription>
      <Textarea
        id={id}
        className="max-h-72 min-h-24"
        maxLength={MAX_INSTRUCTIONS}
        placeholder="Zum Beispiel: Kommentiere den Code auf Deutsch."
        {...field}
      />
      <p className="text-right text-muted-foreground text-xs tabular-nums">
        {field.value.length} von {MAX_INSTRUCTIONS} Zeichen
      </p>
    </Field>
  );
}

function RemoveRow() {
  const installed = useAi((s) => s.engine.installed);
  return (
    <Row
      label="Lokale KI entfernen"
      description={
        installed
          ? "Löscht das KI-Programm und alle Modelle von deinem PC."
          : "Sie ist nicht installiert."
      }
    >
      <Button variant="destructive" disabled={!installed} onClick={() => void askRemoveAi()}>
        Entfernen
      </Button>
    </Row>
  );
}

/** Diese Einstellungen gelten nur für Modelle, die auf dem PC laufen. */
function LocalRows() {
  return (
    <>
      <SelectRow
        setting="profile"
        label="Gedächtnis der KI"
        description="Mehr hilft bei großen Projekten, braucht aber mehr Grafikspeicher."
        options={[
          { value: "sparsam", label: "Sparsam" },
          { value: "ausgewogen", label: "Ausgewogen" },
          { value: "stark", label: "Stark" },
        ]}
      />
      <SelectRow
        setting="temp"
        label="Kreativität"
        description="Niedrig ist für Code meist besser."
        options={[
          { value: 0.1, label: "Sehr niedrig" },
          { value: 0.2, label: "Niedrig" },
          { value: 0.5, label: "Mittel" },
          { value: 0.8, label: "Hoch" },
        ]}
      />
      <SwitchRow
        setting="selfReview"
        label="Code selbst prüfen"
        description="Die KI kontrolliert ihre Arbeit in einem zweiten Durchgang."
      />
    </>
  );
}

export function AiTab() {
  const engine = useSettings((s) => s.engine);
  const claude = useSettings(usesClaude);
  const demo = useSettings((s) => s.aiMode === "demo");
  return (
    <>
      <Section title="Auswahl">
        <SourceRow />
        {!claude && !demo && <ModelRow />}
        {engine === "extern" && !demo && <AddressRow />}
      </Section>
      {claude && <ClaudeSection />}
      <Section title="Arbeitsweise">
        {!claude && <LocalRows />}
        <NumberRow
          setting="maxFix"
          label="Korrekturversuche"
          description="So oft versucht die KI, gefundene Fehler zu beheben."
        />
        <InstructionsRow />
      </Section>
      {inApp && (
        <Section>
          <RemoveRow />
        </Section>
      )}
    </>
  );
}
