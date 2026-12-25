import { ChevronRight } from "lucide-react";
import { type FormEvent, type KeyboardEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { sendCommand, useServer } from "@/stores/server";

/** Gesendete Befehle, ältester zuerst. Bleiben beim Seitenwechsel und Neustart erhalten. */
const history: string[] = [];
const MAX_HISTORY = 100;

export function CommandLine({ example }: { example: string }) {
  const ready = useServer((s) => s.state === "on");
  const [text, setText] = useState("");
  /** Stelle im Verlauf, history.length = neue Eingabe */
  const [position, setPosition] = useState(history.length);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const command = text.trim();
    if (!command) return;
    void sendCommand(command);
    if (history.at(-1) !== command) history.push(command);
    if (history.length > MAX_HISTORY) history.shift();
    setPosition(history.length);
    setText("");
  };

  const browse = (event: KeyboardEvent) => {
    const delta = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!delta || !history.length) return;
    event.preventDefault();
    const next = Math.min(history.length, Math.max(0, position + delta));
    setPosition(next);
    setText(history[next] ?? "");
  };

  return (
    <form className="flex items-center gap-2 border-t px-3 py-2" onSubmit={submit}>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
      <Input
        value={text}
        disabled={!ready}
        maxLength={500}
        autoComplete="off"
        spellCheck={false}
        aria-label="Befehl an den Server"
        placeholder={
          ready
            ? `Befehl an den Server, zum Beispiel: ${example}`
            : "Befehle gehen, sobald der Server läuft"
        }
        className="border-0 bg-transparent! px-1 font-mono text-xs! shadow-none focus-visible:ring-0"
        onChange={(event) => {
          setText(event.target.value);
          setPosition(history.length);
        }}
        onKeyDown={browse}
      />
      <Button type="submit" size="sm" variant="secondary" disabled={!ready || !text.trim()}>
        Senden
      </Button>
    </form>
  );
}
