import { openUrl } from "@tauri-apps/plugin-opener";
import { ExternalLink } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { isClaudeEngine } from "@/domain/claude";
import { CLAUDE_MODELS } from "@/domain/claude-models";
import type { CliStatus } from "@/lib/host";
import {
  deleteClaudeKey,
  openClaudeWindow,
  saveClaudeKey,
  setEngine,
  testAi,
  useAi,
} from "@/stores/ai";
import { useSettings } from "@/stores/settings";
import { NumberRow } from "./input-rows";
import { Row, Section, SelectRow } from "./rows";

const KEYS_URL = "https://platform.claude.com/settings/keys";

/** Alles, was Claude zum Arbeiten braucht. Nur zeigen, wenn Claude ausgewählt ist. */
export function ClaudeSection() {
  const engine = useSettings((s) => s.engine);
  const consent = useSettings((s) => s.claudeConsent);
  if (!isClaudeEngine(engine)) return null;
  return (
    <Section title="Claude">
      {!consent && (
        <Row label="Zustimmung" description="Claude arbeitet im Internet und braucht dein Ja.">
          <Button onClick={() => void setEngine(engine)}>Ansehen</Button>
        </Row>
      )}
      {engine === "claude-api" ? <KeyRow /> : <CliRow />}
      <SelectRow
        setting="claudeModel"
        label="Modell"
        description="Stärkere Modelle lösen schwere Aufgaben besser, kosten aber mehr."
        options={CLAUDE_MODELS.map(({ id, name, hint }) => ({
          value: id,
          label: `${name} (${hint})`,
        }))}
      />
      <SelectRow
        setting="agentAccess"
        label="Zugriff auf deinen PC"
        description="Claude kann Befehle ausführen, Dateien ändern und Minecraft bedienen. Ohne Nachfrage gilt das für den ganzen PC, auch wenn Claude sich irrt."
        options={[
          { value: "ask", label: "Vorher fragen" },
          { value: "full", label: "Alles ohne Nachfrage" },
        ]}
      />
      {engine === "claude-api" && (
        <NumberRow
          setting="claudeBudget"
          label="Kostengrenze je Aufgabe in Dollar"
          description="Danach hält Claude an. Der letzte Schritt kann etwas darüber liegen."
        />
      )}
    </Section>
  );
}

function KeyRow() {
  const id = useId();
  const [key, setKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const saved = useAi((s) => s.hasClaudeKey);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    const problem = await saveClaudeKey(key);
    setSaving(false);
    setError(problem);
    if (!problem) setKey("");
  };

  if (saved)
    return (
      <Row
        label="API-Schlüssel"
        description="Gespeichert in der Windows-Anmeldeinformationsverwaltung."
      >
        <Button variant="outline" onClick={() => void deleteClaudeKey()}>
          Schlüssel löschen
        </Button>
      </Row>
    );
  return (
    <Row
      label="API-Schlüssel"
      description="Du erstellst ihn in der Claude Console. Bezahlt wird nach Verbrauch, ein Claude-Abo gilt hier nicht."
      error={error}
      htmlFor={id}
    >
      <form className="flex flex-wrap gap-2" onSubmit={(event) => void save(event)}>
        <Input
          id={id}
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder="sk-ant-…"
          className="w-56 font-mono text-xs!"
          value={key}
          aria-invalid={error !== null}
          onChange={(event) => {
            setKey(event.target.value);
            setError(null);
          }}
        />
        <Button type="submit" disabled={saving || !key.trim()}>
          {saving && <Spinner />}
          Speichern
        </Button>
        <Button type="button" variant="outline" onClick={() => void openUrl(KEYS_URL)}>
          Schlüssel erstellen
          <ExternalLink />
        </Button>
      </form>
    </Row>
  );
}

function describeCli(cli: CliStatus | null): string {
  if (!cli) return "Wird geprüft.";
  if (!cli.installed)
    return "Noch nicht installiert. Das Programm kommt direkt von Anthropic, ein Fenster zeigt den Fortschritt.";
  if (cli.outdated) return `Version ${cli.version} ist zu alt. Installiere es noch einmal.`;
  if (!cli.loggedIn) return "Installiert, aber noch nicht angemeldet.";
  const account = cli.auth === "claude.ai" ? "deinem Claude-Konto" : "einem API-Zugang";
  return `Version ${cli.version}, angemeldet mit ${account}.`;
}

function CliRow() {
  const cli = useAi((s) => s.cli);
  const [checking, setChecking] = useState(false);
  const check = async () => {
    setChecking(true);
    await testAi();
    setChecking(false);
  };
  const needsInstall = cli && (!cli.installed || cli.outdated);
  return (
    <Row label="Claude Code" description={describeCli(cli)}>
      <div className="flex flex-wrap gap-2">
        {needsInstall && (
          <Button onClick={() => void openClaudeWindow("install")}>Installieren</Button>
        )}
        {cli && !needsInstall && !cli.loggedIn && (
          <Button onClick={() => void openClaudeWindow("login")}>Anmelden</Button>
        )}
        <Button variant="outline" disabled={checking} onClick={() => void check()}>
          {checking && <Spinner />}
          Prüfen
        </Button>
      </div>
    </Row>
  );
}
