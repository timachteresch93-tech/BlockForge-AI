import { type ReactNode, useId } from "react";
import { Card } from "@/components/ui/card";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { Settings } from "@/domain/settings";
import { setSetting, useSettings } from "@/stores/settings";

/** Alle Einstellungen, deren Wert zum Typ T passt */
export type SettingKey<T> = {
  [K in keyof Settings]: Settings[K] extends T ? K : never;
}[keyof Settings];

export function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section>
      {title && <h3 className="mb-2 px-1 font-medium text-muted-foreground text-sm">{title}</h3>}
      <Card className="py-0">
        <FieldGroup className="gap-0 divide-y">{children}</FieldGroup>
      </Card>
    </section>
  );
}

type RowText = { label: string; description?: ReactNode };

/** Eine Zeile: links Name und Erklärung, rechts das Bedienelement. */
export function Row({
  label,
  description,
  error,
  htmlFor,
  labelId,
  compact,
  children,
}: RowText & {
  error?: string | null;
  /** id des Bedienelements */
  htmlFor?: string;
  /** Eigene id für den Namen, wenn das Bedienelement per aria-labelledby darauf zeigt */
  labelId?: string;
  /** Bleibt auch bei wenig Platz einzeilig */
  compact?: boolean;
  children?: ReactNode;
}) {
  return (
    <Field
      orientation={compact ? "horizontal" : "responsive"}
      data-invalid={error ? true : undefined}
      className="items-center! gap-x-6 px-5 py-4"
    >
      <FieldContent className="gap-0.5">
        {htmlFor ? (
          <FieldLabel htmlFor={htmlFor}>{label}</FieldLabel>
        ) : (
          <FieldTitle id={labelId}>{label}</FieldTitle>
        )}
        {description && <FieldDescription className="text-pretty">{description}</FieldDescription>}
        {error && <FieldError>{error}</FieldError>}
      </FieldContent>
      {children}
    </Field>
  );
}

/** Kurze Angabe am rechten Rand, zum Beispiel „Nur dieser PC“. */
export function RowValue({ children }: { children: ReactNode }) {
  return (
    <span className="shrink-0 text-muted-foreground text-sm" data-selectable>
      {children}
    </span>
  );
}

export function SwitchRow({ setting, ...text }: RowText & { setting: SettingKey<boolean> }) {
  const id = useId();
  const checked = useSettings((s) => s[setting]);
  return (
    <Row {...text} htmlFor={id} compact>
      <Switch id={id} checked={checked} onCheckedChange={(next) => setSetting(setting, next)} />
    </Row>
  );
}

export type SelectOption = { value: string; label: string };

export function SelectControl({
  id,
  value,
  options,
  onChange,
  className = "min-w-44",
}: {
  id: string;
  value: string;
  options: readonly SelectOption[];
  onChange: (value: string) => void;
  className?: string;
}) {
  // Gültige Werte aus älteren Daten, die nicht zur Auswahl stehen, trotzdem anzeigen
  const known = options.some((option) => option.value === value);
  const all = known ? options : [...options, { value, label: value }];
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} className={className}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" align="end">
        {all.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function SelectRow<K extends SettingKey<string | number>>({
  setting,
  options,
  ...text
}: RowText & { setting: K; options: readonly { value: Settings[K]; label: string }[] }) {
  const id = useId();
  const value = useSettings((s) => s[setting]);
  return (
    <Row {...text} htmlFor={id}>
      <SelectControl
        id={id}
        value={String(value)}
        options={options.map((option) => ({ ...option, value: String(option.value) }))}
        onChange={(next) => {
          const option = options.find((o) => String(o.value) === next);
          if (option) setSetting(setting, option.value);
        }}
      />
    </Row>
  );
}
