import { NumberRow } from "./input-rows";
import { Section, SelectRow, SwitchRow } from "./rows";

export function EditorTab() {
  return (
    <Section>
      <NumberRow setting="edFont" label="Schriftgröße in Pixeln" />
      <SelectRow
        setting="tab"
        label="Einrückung"
        description="So viele Leerzeichen fügt die Tabulatortaste ein."
        options={[2, 4, 8].map((value) => ({ value, label: `${value} Leerzeichen` }))}
      />
      <SwitchRow
        setting="wrap"
        label="Lange Zeilen umbrechen"
        description="Du musst dann nicht seitlich scrollen."
      />
      <SwitchRow setting="lineNumbers" label="Zeilennummern" />
      <SwitchRow
        setting="highlight"
        label="Farbiger Code"
        description="Hebt Befehle, Texte und Zahlen farbig hervor."
      />
    </Section>
  );
}
