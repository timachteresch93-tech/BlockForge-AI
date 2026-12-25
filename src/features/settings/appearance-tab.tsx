import { Monitor, Moon, Sun } from "lucide-react";
import { useId } from "react";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { Accent, Theme } from "@/domain/settings";
import { cn } from "@/lib/utils";
import { setSetting, useSettings } from "@/stores/settings";
import { Row, Section, SelectRow, SwitchRow } from "./rows";

const THEMES: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Hell", icon: Sun },
  { value: "dark", label: "Dunkel", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

/** Vorschau der Akzentfarben. Die gewählte zeigt sich selbst über `primary`. */
const ACCENTS: { value: Accent; label: string; swatch: string }[] = [
  { value: "smaragd", label: "Smaragd", swatch: "bg-emerald-500 dark:bg-emerald-500" },
  { value: "blau", label: "Blau", swatch: "bg-blue-500 dark:bg-blue-500" },
  { value: "lila", label: "Lila", swatch: "bg-purple-500 dark:bg-purple-500" },
  { value: "orange", label: "Orange", swatch: "bg-orange-500 dark:bg-orange-500" },
];

function ThemeRow() {
  const id = useId();
  const theme = useSettings((s) => s.theme);
  return (
    <Row label="Design" description="„System“ richtet sich nach Windows." labelId={id}>
      <ToggleGroup
        type="single"
        variant="outline"
        spacing={0}
        aria-labelledby={id}
        value={theme}
        onValueChange={(value) => {
          const next = THEMES.find((t) => t.value === value);
          if (next) setSetting("theme", next.value);
        }}
      >
        {THEMES.map(({ value, label, icon: Icon }) => (
          <ToggleGroupItem
            key={value}
            value={value}
            className="px-3! data-[state=on]:bg-primary/15 data-[state=on]:text-primary"
          >
            <Icon />
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Row>
  );
}

function AccentRow() {
  const id = useId();
  const accent = useSettings((s) => s.accent);
  return (
    <Row label="Akzentfarbe" labelId={id}>
      <RadioGroup
        aria-labelledby={id}
        className="flex w-auto flex-wrap gap-2"
        value={accent}
        onValueChange={(value) => {
          const next = ACCENTS.find((a) => a.value === value);
          if (next) setSetting("accent", next.value);
        }}
      >
        {ACCENTS.map(({ value, label, swatch }) => (
          <Label
            key={value}
            className="h-9 rounded-md border px-2.5 font-normal transition-colors hover:bg-muted has-data-checked:border-primary has-data-checked:bg-primary/10"
          >
            <RadioGroupItem value={value} className={cn("border-transparent", swatch)} />
            {label}
          </Label>
        ))}
      </RadioGroup>
    </Row>
  );
}

export function AppearanceTab() {
  return (
    <>
      <Section title="Farben">
        <ThemeRow />
        <AccentRow />
        <SwitchRow
          setting="contrast"
          label="Hoher Kontrast"
          description="Kräftigere Texte und Rahmen."
        />
      </Section>
      <Section title="Größe und Bewegung">
        <SelectRow
          setting="scale"
          label="Größe der Oberfläche"
          options={[90, 100, 110, 125].map((value) => ({ value, label: `${value} %` }))}
        />
        <SelectRow
          setting="chatFont"
          label="Schriftgröße im Chat"
          options={[
            { value: 13, label: "Klein" },
            { value: 14, label: "Normal" },
            { value: 16, label: "Groß" },
            { value: 18, label: "Sehr groß" },
          ]}
        />
        <SwitchRow setting="motion" label="Animationen" description="Weiche Übergänge anzeigen." />
      </Section>
    </>
  );
}
