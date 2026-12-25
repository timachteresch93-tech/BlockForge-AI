import { Copy, Download, Scale } from "lucide-react";
import { useId, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  LEGAL_IDS,
  type LegalBlock,
  type LegalId,
  legalBlocks,
  legalText,
  legalTitle,
} from "@/domain/legal";
import type { LegalData } from "@/domain/settings";
import { copyText } from "@/lib/copy-text";
import { saveFile } from "@/stores/save-file";
import { setLegalField, useSettings } from "@/stores/settings";
import { SelectControl } from "./rows";
import { useDraft } from "./use-draft";

const PROVIDER_FIELDS: { key: keyof LegalData; label: string }[] = [
  { key: "name", label: "Vollständiger Name oder Firma" },
  { key: "adresse", label: "Straße, PLZ und Ort" },
  { key: "email", label: "E-Mail" },
  { key: "telefon", label: "Telefon oder Kontaktformular" },
  { key: "ustid", label: "Umsatzsteuer-ID (falls vorhanden)" },
];
const OPTIONS = LEGAL_IDS.map((id) => ({ value: id, label: legalTitle(id) }));

function Block({ type, parts }: LegalBlock) {
  const content = parts.map(({ text, missing }, index) =>
    missing ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: feste Textstücke ohne eigene Kennung
      <mark key={index} className="rounded bg-warning/20 px-1 text-warning">
        {text}
      </mark>
    ) : (
      text
    ),
  );
  if (type === "heading")
    return <h4 className="mt-6 mb-1.5 font-medium text-foreground first:mt-0">{content}</h4>;
  if (type === "item")
    return (
      <p className="relative pl-4 before:absolute before:left-0 before:content-['•']">{content}</p>
    );
  return <p className="mb-1.5">{content}</p>;
}

function LegalDocument() {
  const selectId = useId();
  const [id, setId] = useState<LegalId>("datenschutz");
  const provider = useSettings((s) => s.legal);
  return (
    <Card className="gap-0 py-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3">
        <label htmlFor={selectId} className="sr-only">
          Text auswählen
        </label>
        <SelectControl
          id={selectId}
          value={id}
          options={OPTIONS}
          onChange={(value) => setId(LEGAL_IDS.find((known) => known === value) ?? id)}
          className="min-w-64"
        />
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => void copyText(legalText(id, provider), "Text kopiert")}
          >
            <Copy />
            Kopieren
          </Button>
          <Button
            variant="outline"
            onClick={() => void saveFile(`${id}.txt`, legalText(id, provider))}
          >
            <Download />
            Speichern
          </Button>
        </div>
      </div>
      <article
        aria-label={legalTitle(id)}
        className="px-5 py-5 text-muted-foreground text-sm leading-relaxed"
        data-selectable
      >
        {legalBlocks(id, provider).map((block, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: feste Reihenfolge, Absätze haben keine Kennung
          <Block key={`${id}-${index}`} {...block} />
        ))}
        <p className="mt-6 text-xs">Stand: Dezember 2026, Entwurf</p>
      </article>
    </Card>
  );
}

function ProviderField({ name, label }: { name: keyof LegalData; label: string }) {
  const id = useId();
  const stored = useSettings((s) => s.legal[name]);
  const { field } = useDraft(stored, (text) => {
    setLegalField(name, text);
    return null;
  });
  return (
    <Field className="gap-1.5">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} maxLength={160} {...field} />
    </Field>
  );
}

export function LegalTab() {
  return (
    <>
      <Alert>
        <Scale className="text-warning" />
        <AlertTitle>Entwürfe, keine Rechtsberatung</AlertTitle>
        <AlertDescription>
          Lass die Texte vor einem Verkauf von einer Anwaltskanzlei prüfen.
        </AlertDescription>
      </Alert>
      <LegalDocument />
      <section>
        <h3 className="mb-2 px-1 font-medium text-muted-foreground text-sm">Anbieterdaten</h3>
        <Card className="gap-4 px-5 py-5">
          <FieldDescription>
            Werden in die Texte eingesetzt und nur auf diesem PC gespeichert.
          </FieldDescription>
          <div className="grid gap-4 @lg/settings:grid-cols-2">
            {PROVIDER_FIELDS.map(({ key, label }) => (
              <ProviderField key={key} name={key} label={label} />
            ))}
          </div>
        </Card>
      </section>
    </>
  );
}
