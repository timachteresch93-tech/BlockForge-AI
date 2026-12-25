import { Link, useNavigate } from "@tanstack/react-router";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { formatSize } from "@/domain/format";
import { askClearChats, askRestoreBackup, askWipeData, exportBackup } from "@/stores/flows/data";
import { usePersistence } from "@/stores/persistence";
import { useProjects } from "@/stores/projects";
import { Row, RowValue, Section, SwitchRow } from "./rows";

function BackupRows() {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Row
        label="Sicherung exportieren"
        description="Speichert Projekte, Chats und Einstellungen in einer Datei. Damit kannst du auch auf einen anderen PC umziehen."
      >
        <Button variant="outline" onClick={() => void exportBackup()}>
          Exportieren
        </Button>
      </Row>
      <Row label="Sicherung einspielen" description="Ersetzt alle aktuellen Daten.">
        <Button variant="outline" onClick={() => input.current?.click()}>
          Datei auswählen
        </Button>
        <input
          ref={input}
          type="file"
          accept=".json,application/json"
          aria-label="Sicherungsdatei"
          className="hidden"
          onChange={(event) => {
            const [file] = event.target.files ?? [];
            // Dieselbe Datei soll sich danach erneut auswählen lassen
            event.target.value = "";
            if (file) void askRestoreBackup(file);
          }}
        />
      </Row>
    </>
  );
}

function StorageRow() {
  const bytes = usePersistence((s) => s.bytes);
  const count = useProjects((s) => s.projects.length);
  return (
    <Row
      label="Speicherort"
      description={
        <>
          Alles liegt in einer Datei auf diesem PC, im Ordner{" "}
          <span className="font-mono text-xs" data-selectable>
            %LOCALAPPDATA%\BlockForgeAI
          </span>
          .
        </>
      }
    >
      <RowValue>
        {count} {count === 1 ? "Projekt" : "Projekte"}, {formatSize(bytes)}
      </RowValue>
    </Row>
  );
}

export function PrivacyTab() {
  const navigate = useNavigate();
  const wipe = async () => {
    if (await askWipeData()) await navigate({ to: "/" });
  };
  return (
    <>
      <Section title="Was ins Internet geht">
        <Row
          label="Telemetrie und Werbung"
          description="Es gibt keinen Schalter, weil nichts gesendet wird."
        >
          <RowValue>Keine</RowValue>
        </Row>
        <Row
          label="Verbindungen"
          description="BlockForge lädt KI, Bauwerkzeuge und Testserver erst herunter, wenn du sie brauchst. Nach App-Updates sucht es bei GitHub. Der laufende Testserver kann Mojang und Statistikdienste der Server-Software kontaktieren. Projekte und Chats bleiben auf deinem PC, außer du wählst Claude als KI. Dann gehen sie zum Bearbeiten an Anthropic."
        >
          <RowValue>Nur bei Bedarf</RowValue>
        </Row>
        <Row label="Datenschutzerklärung" description="Der ausführliche Text zum Nachlesen.">
          <Button asChild variant="outline">
            <Link to="/settings" search={{ tab: "recht" }}>
              Lesen
            </Link>
          </Button>
        </Row>
      </Section>
      <Section title="Was gespeichert wird">
        <SwitchRow
          setting="saveChat"
          label="Chatverläufe speichern"
          description="Wenn aus, verschwinden Chats beim Schließen der App."
        />
        <SwitchRow
          setting="saveThumbs"
          label="Bildvorschauen speichern"
          description="Kleine Vorschauen deiner Bilder im Chatverlauf."
        />
        <SwitchRow
          setting="voice"
          label="Spracheingabe"
          description="Kann Aufnahmen zur Erkennung an Microsoft oder Google senden."
        />
        <StorageRow />
      </Section>
      <Section title="Sicherung">
        <BackupRows />
      </Section>
      <Section title="Löschen">
        <Row label="Chats löschen" description="In allen Projekten. Der Code bleibt erhalten.">
          <Button variant="destructive" onClick={() => void askClearChats()}>
            Chats löschen
          </Button>
        </Row>
        <Row
          label="Alles löschen"
          description="Projekte, Chats, Einstellungen, Testserver und der API-Schlüssel. Die geladene KI bleibt."
        >
          <Button variant="destructive" onClick={() => void wipe()}>
            Alles löschen
          </Button>
        </Row>
      </Section>
    </>
  );
}
