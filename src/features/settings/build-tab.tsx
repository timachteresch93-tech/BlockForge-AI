import { useId } from "react";
import { SoftwareLogo } from "@/components/software-logo";
import { GROUPS, SOFTWARE, SOFTWARE_IDS } from "@/domain/software";
import { confirm } from "@/stores/dialogs";
import { useProjects } from "@/stores/projects";
import { setSetting, useSettings } from "@/stores/settings";
import { Combobox } from "./combobox";
import { NumberRow, TextRow } from "./input-rows";
import { Row, RowValue, Section, SwitchRow } from "./rows";

const SOFTWARE_GROUPS = GROUPS.map((heading) => ({
  heading,
  options: SOFTWARE_IDS.filter((id) => SOFTWARE[id].group === heading),
}));

/** Weniger Stände heißt, dass ältere sofort wegfallen. Das soll niemanden überraschen. */
async function saveMaxSnapshots(max: number) {
  const lost = useProjects
    .getState()
    .projects.reduce((sum, project) => sum + Math.max(0, project.history.length - max), 0);
  const accepted =
    lost === 0 ||
    (await confirm({
      title: `Nur noch ${max} Stände behalten?`,
      body:
        lost === 1
          ? "Der älteste gespeicherte Stand wird dabei endgültig gelöscht."
          : `Dabei werden ${lost} ältere Stände endgültig gelöscht.`,
      confirmLabel: "Löschen und übernehmen",
      danger: true,
    }));
  if (accepted) setSetting("maxSnap", max);
}

function DefaultPlatform() {
  const softwareId = useId();
  const versionId = useId();
  const sw = useSettings((s) => s.defSw);
  const version = useSettings((s) => s.defVer);
  return (
    <>
      <Row label="Standard-Software" htmlFor={softwareId}>
        <Combobox
          id={softwareId}
          value={sw}
          groups={SOFTWARE_GROUPS}
          onChange={(value) => setSetting("defSw", value)}
          icon={(value) => <SoftwareLogo software={value} />}
        />
      </Row>
      <Row
        label="Standard-Version"
        description="Sollte zu deinem Minecraft passen."
        htmlFor={versionId}
      >
        <Combobox
          id={versionId}
          value={version}
          groups={[{ options: SOFTWARE[sw].versions }]}
          onChange={(value) => setSetting("defVer", value)}
        />
      </Row>
    </>
  );
}

export function BuildTab() {
  return (
    <>
      <Section title="Neue Projekte">
        <TextRow
          setting="author"
          label="Autor"
          description="Steht in neuen Plugins."
          placeholder="Dein Name"
        />
        <TextRow
          setting="pkg"
          label="Standard-Paket"
          description="Ordnername für Java-Code, zum Beispiel de.meinname."
        />
        <DefaultPlatform />
      </Section>
      <Section title="Bauen und sichern">
        <SwitchRow
          setting="autoFix"
          label="Fehler automatisch beheben"
          description="Behebt einfache Strukturfehler vor dem Bauen."
        />
        <SwitchRow
          setting="autoSnap"
          label="Vor Änderungen sichern"
          description="Legt automatisch einen Stand im Verlauf an."
        />
        <NumberRow
          setting="maxSnap"
          label="Gespeicherte Stände"
          description="Pro Projekt. Ältere werden entfernt."
          save={(value) => void saveMaxSnapshots(value)}
        />
        <Row label="Java" description="Wird passend zur Minecraft-Version gewählt.">
          <RowValue>17, 21 oder 25</RowValue>
        </Row>
      </Section>
    </>
  );
}
