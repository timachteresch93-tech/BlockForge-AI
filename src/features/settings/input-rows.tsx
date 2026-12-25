import { Minus, Plus } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import { Input } from "@/components/ui/input";
import { checkSetting, NUMBER_RANGES } from "@/domain/settings";
import { setSetting, useSettings } from "@/stores/settings";
import { Row, type SettingKey } from "./rows";
import { useDraft } from "./use-draft";

type RowText = { label: string; description?: string };

/** Textfeld mit Prüfung. */
export function TextRow({
  setting,
  placeholder,
  ...text
}: RowText & { setting: "author" | "pkg"; placeholder?: string }) {
  const id = useId();
  const stored = useSettings((s) => s[setting]);
  const { error, field } = useDraft(stored, (input) => {
    const result = checkSetting(setting, input);
    if (!result.ok) return result.error;
    setSetting(setting, result.value);
    return null;
  });
  return (
    <Row {...text} htmlFor={id} error={error}>
      <Input
        id={id}
        className="min-w-60"
        maxLength={120}
        spellCheck={false}
        placeholder={placeholder}
        {...field}
      />
    </Row>
  );
}

type NumberSetting = SettingKey<number> & keyof typeof NUMBER_RANGES;

/** Ganze Zahl mit erlaubtem Bereich. Die Knöpfe ändern den Wert um eins. */
export function NumberRow({
  setting,
  save = (value) => void setSetting(setting, value),
  ...text
}: RowText & { setting: NumberSetting; save?: (value: number) => void }) {
  const id = useId();
  const [min, max] = NUMBER_RANGES[setting];
  const stored = useSettings((s) => s[setting]);
  const { error, field, apply } = useDraft(String(stored), (input) => {
    const value = Number(input);
    if (!/^\d+$/.test(input.trim())) return "Bitte gib eine ganze Zahl ein.";
    if (value < min || value > max) return `Erlaubt sind Werte von ${min} bis ${max}.`;
    if (value !== stored) save(value);
    return null;
  });

  const step = (label: string, delta: number) => (
    <Button
      variant="outline"
      size="icon"
      aria-label={`${text.label} ${label}`}
      disabled={stored + delta < min || stored + delta > max}
      onClick={() => apply(String(stored + delta))}
    >
      {delta < 0 ? <Minus /> : <Plus />}
    </Button>
  );

  return (
    <Row {...text} htmlFor={id} error={error}>
      <ButtonGroup>
        {step("verringern", -1)}
        <Input id={id} inputMode="numeric" className="w-18 text-center tabular-nums" {...field} />
        {step("erhöhen", 1)}
      </ButtonGroup>
    </Row>
  );
}
