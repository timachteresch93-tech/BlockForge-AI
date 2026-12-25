import { Link } from "@tanstack/react-router";
import { ChevronRight, Sparkles } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { modelName } from "@/domain/models";
import type { Settings } from "@/domain/settings";
import { inApp } from "@/lib/host";
import { activateModel, connectAi, describeAi, disableAi, useAi } from "@/stores/ai";
import { askRemoveAi } from "@/stores/flows/data";
import { setSetting, useSettings } from "@/stores/settings";
import { AiSource } from "./ai-source";
import { NumberRow } from "./input-rows";
import { Row, Section, SelectControl, SelectRow, SwitchRow } from "./rows";
import { useDraft } from "./use-draft";

const MODES: { value: Settings["aiMode"]; label: string }[] = [
  { value: "ollama", label: "Lokale KI (empfohlen)" },
  { value: "demo", label: "Aus, nur Vorlagen" },
];

function ModeRow() {
  const id = useId();
  const mode = useSettings((s) => s.aiMode);
  const change = (value: string) => {
    if (value === "demo") return disableAi();
    setSetting("aiMode", "ollama");
    // Ohne KI gestartet: Dann läuft das KI-Programm noch nicht
    void connectAi();
  };
  return (
    <Row
      label="KI benutzen"
      description="Ohne KI kannst du nur feste Vorlagen einbauen."
      htmlFor={id}
    >
      <SelectControl id={id} value={mode} options={MODES} onChange={change} className="min-w-56" />
    </Row>
  );
}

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
      label="KI entfernen"
      description={
        installed
          ? "Löscht das KI-Programm und alle Modelle von deinem PC."
          : "Die eingebaute KI ist nicht installiert."
      }
    >
      <Button variant="destructive" disabled={!installed} onClick={() => void askRemoveAi()}>
        Entfernen
      </Button>
    </Row>
  );
}

export function AiTab() {
  return (
    <>
      <Section title="Auswahl">
        <ModeRow />
        <ModelRow />
      </Section>
      <Section title="Arbeitsweise">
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
      <AiSource
        trigger={
          <Button variant="ghost" className="group/advanced w-fit text-muted-foreground">
            <ChevronRight className="transition-transform group-data-[state=open]/advanced:rotate-90" />
            Für Fortgeschrittene
          </Button>
        }
      />
    </>
  );
}
