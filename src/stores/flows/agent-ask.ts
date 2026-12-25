import type { Files } from "@/domain/project";
import { type AgentAsk, host } from "@/lib/host";
import { confirm } from "../dialogs";
import type { Run } from "../run";
import { askPermissions } from "./permissions";

const QUESTIONS: Record<string, string> = {
  powershell: "Darf Claude diesen Befehl ausführen?",
  PowerShell: "Darf Claude diesen Befehl ausführen?",
  Bash: "Darf Claude diesen Befehl ausführen?",
  read_file: "Darf Claude diese Datei außerhalb des Projekts lesen?",
  Read: "Darf Claude diese Datei außerhalb des Projekts lesen?",
  write_file: "Darf Claude diese Datei außerhalb des Projekts ändern?",
  edit_file: "Darf Claude diese Datei außerhalb des Projekts ändern?",
  Write: "Darf Claude diese Datei außerhalb des Projekts ändern?",
  Edit: "Darf Claude diese Datei außerhalb des Projekts ändern?",
  screenshot: "Darf Claude deinen ganzen Bildschirm sehen?",
  input: "Darf Claude Maus und Tastatur für den ganzen PC benutzen?",
};
const MAX_DETAIL = 1500;

async function decide(run: Run, { tool, detail }: AgentAsk): Promise<boolean> {
  // Bauen und Starten führen nur die Build-Skripte aus, dafür gibt es schon eine Zustimmung
  if (tool === "build_project" || tool === "minecraft_start")
    return askPermissions(run, JSON.parse(detail) as Files).then(
      () => true,
      () => false,
    );
  const short =
    detail.length > MAX_DETAIL
      ? `${detail.slice(0, MAX_DETAIL)}\n… und ${detail.length - MAX_DETAIL} weitere Zeichen`
      : detail;
  return confirm(
    {
      title: QUESTIONS[tool] ?? `Darf Claude „${tool}“ benutzen?`,
      body: short,
      confirmLabel: "Erlauben",
    },
    run.signal,
  );
}

/** Beantwortet Rückfragen während eines Auftrags. Liefert das Ende dieser Bereitschaft. */
export const answerAsks = (run: Run) =>
  host.onAgentAsk((ask) => {
    void decide(run, ask).then((allow) => host.agentAnswer(ask.id, allow));
  });
