import { Check, HardDriveDownload, Scale, Trash2, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { RadioGroupItem } from "@/components/ui/radio-group";
import { formatGb } from "@/domain/format";
import type { ModelInfo } from "@/domain/models";
import { askDeleteModel } from "@/stores/flows/data";
import { ModelLogo } from "./model-logo";

export type ModelState = "missing" | "loaded" | "active";

export function ModelCard({
  model: { id, name, tag, gb, description, license },
  state,
  recommended,
  tooBig,
  deletable,
}: {
  model: ModelInfo;
  state: ModelState;
  recommended: boolean;
  /** Passt nicht in den Grafikspeicher dieses PCs */
  tooBig: boolean;
  deletable: boolean;
}) {
  return (
    <div className="relative">
      <FieldLabel
        htmlFor={id}
        className="h-full cursor-pointer rounded-xl! bg-card shadow-xs transition-colors *:data-[slot=field]:p-4"
      >
        <Field orientation="horizontal" className="h-full items-start">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
            <ModelLogo model={id} className="size-6" />
          </span>
          <FieldContent className="h-full min-w-0 gap-1.5">
            <span className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-base leading-none">{name}</span>
              {recommended ? (
                <Badge>Empfohlen für deinen PC</Badge>
              ) : (
                <Badge variant="secondary">{tag}</Badge>
              )}
            </span>
            <FieldDescription className="mt-0! text-xs leading-relaxed">
              {description}
            </FieldDescription>
            {tooBig && (
              <span className="flex gap-1.5 font-normal text-warning text-xs leading-relaxed">
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                Größer als dein Grafikspeicher, läuft deshalb langsam.
              </span>
            )}
            <span className="mt-auto flex min-h-8 items-end gap-4 font-normal text-muted-foreground text-xs [&_svg]:size-3.5">
              {state === "missing" ? (
                <span className="flex items-center gap-1.5">
                  <HardDriveDownload />
                  {formatGb(gb)}
                </span>
              ) : (
                <span className="flex items-center gap-1.5 font-medium text-success">
                  <Check />
                  {state === "active" ? "Wird benutzt" : "Geladen"}
                </span>
              )}
              <span className="flex items-center gap-1.5">
                <Scale />
                {license}
              </span>
            </span>
          </FieldContent>
          <RadioGroupItem value={id} id={id} aria-label={name} />
        </Field>
      </FieldLabel>
      {/* Außerhalb des Labels, sonst würde der Klick auch die Karte auswählen */}
      {deletable && (
        <Button
          variant="ghost"
          size="icon-sm"
          className="absolute right-2.5 bottom-2.5 text-muted-foreground hover:text-destructive"
          aria-label={`${name} löschen`}
          title={`${name} löschen`}
          onClick={() => void askDeleteModel(id)}
        >
          <Trash2 />
        </Button>
      )}
    </div>
  );
}
