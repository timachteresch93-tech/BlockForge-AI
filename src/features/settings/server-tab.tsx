import { Button } from "@/components/ui/button";
import { GIB } from "@/domain/format";
import { useAi } from "@/stores/ai";
import { useServer } from "@/stores/server";
import { setSetting, useSettings } from "@/stores/settings";
import { NumberRow } from "./input-rows";
import { Row, RowValue, Section, SwitchRow } from "./rows";

export function ServerTab() {
  const eula = useSettings((s) => s.eula);
  const ram = useAi((s) => s.info?.pc.ram ?? 0);
  const running = useServer((s) => s.state !== "off");
  return (
    <>
      {running && (
        <p className="px-1 text-muted-foreground text-sm">
          Der Testserver läuft gerade. Änderungen gelten ab dem nächsten Start.
        </p>
      )}
      <Section title="Leistung und Welt">
        <NumberRow
          setting="srvRam"
          label="Arbeitsspeicher in GB"
          description={`Für Plugins reichen meist 2 GB, für Mods 4 GB.${ram ? ` Dein PC hat ${Math.round(ram / GIB)} GB.` : ""}`}
        />
        <SwitchRow
          setting="srvFlat"
          label="Flache Welt"
          description="Startet schneller. Gilt für neue Testwelten."
        />
      </Section>
      <Section title="Verbindung">
        <SwitchRow
          setting="srvOnline"
          label="Echte Minecraft-Konten prüfen"
          description="Lass das an, wenn du mit deinem normalen Konto spielst."
        />
        <NumberRow
          setting="srvPort"
          label="Port"
          description="Nur ändern, wenn schon ein anderer Server läuft."
        />
        <Row label="Netzwerk" description="Andere Geräte können den Testserver nicht erreichen.">
          <RowValue>Nur dieser PC</RowValue>
        </Row>
      </Section>
      <Section title="Zustimmung">
        <Row
          label="Minecraft-EULA"
          description={eula ? "Du hast zugestimmt." : "Wird beim ersten Start gefragt."}
        >
          {eula && (
            <Button variant="outline" onClick={() => setSetting("eula", false)}>
              Zustimmung zurücknehmen
            </Button>
          )}
        </Row>
      </Section>
    </>
  );
}
