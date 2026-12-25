import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { SHORTCUTS } from "@/features/shell/use-app-hotkeys";
import { Row, Section } from "./rows";

export function ShortcutsTab() {
  return (
    <Section>
      {SHORTCUTS.map(({ label, keys }) => (
        <Row key={label} label={label} compact>
          <KbdGroup>
            {keys.map((key) => (
              <Kbd key={key} className="h-6 min-w-6 border px-1.5">
                {key}
              </Kbd>
            ))}
          </KbdGroup>
        </Row>
      ))}
    </Section>
  );
}
