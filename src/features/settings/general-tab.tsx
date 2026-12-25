import { Button } from "@/components/ui/button";
import { askResetSettings } from "@/stores/flows/data";
import { NumberRow } from "./input-rows";
import { Row, Section, SelectRow, SwitchRow } from "./rows";

export function GeneralTab() {
  return (
    <>
      <Section>
        <SelectRow
          setting="start"
          label="Beim Öffnen zeigen"
          description="Diese Seite siehst du, wenn BlockForge startet."
          options={[
            { value: "home", label: "Startseite" },
            { value: "workspace", label: "Letztes Projekt" },
          ]}
        />
        <SwitchRow
          setting="autosave"
          label="Automatisch speichern"
          description="Speichert beim Tippen. Sonst speicherst du mit Strg+S."
        />
        <SwitchRow
          setting="confirmDelete"
          label="Vor dem Löschen fragen"
          description="Schützt vor versehentlichem Löschen."
        />
        <NumberRow
          setting="toastSec"
          label="Dauer von Meldungen in Sekunden"
          description="So lange bleiben kurze Hinweise unten rechts stehen."
        />
      </Section>
      <Section>
        <Row
          label="Alle Einstellungen zurücksetzen"
          description="Projekte und Anbieterdaten bleiben erhalten."
        >
          <Button variant="outline" onClick={() => void askResetSettings()}>
            Zurücksetzen
          </Button>
        </Row>
      </Section>
    </>
  );
}
