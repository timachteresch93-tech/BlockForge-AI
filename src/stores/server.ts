import { toast } from "sonner";
import { create } from "zustand";
import { host, inApp, type LogLine, type ServerState, toHostError } from "@/lib/host";
import { showBanner } from "./banner";
import { appendLines, createLineBuffer, type LogEntry } from "./log-lines";
import { useRun } from "./run";
import { getSettings, setSetting } from "./settings";

type ServerStore = ServerState & {
  /** Projekt, für das der Server zuletzt gestartet wurde */
  projectId: string | null;
  /** Port, mit dem der Server gestartet wurde */
  port: number;
  log: LogEntry[];
  /** Anzahl erkannter Fehler seit dem Start */
  errors: number;
};

export const useServer = create<ServerStore>()(() => ({
  state: "off",
  text: "",
  pct: -1,
  crashed: false,
  projectId: null,
  port: 25565,
  log: [],
  errors: 0,
}));
/** Der Server gehört einem anderen Projekt als dem gezeigten. */
export const useForeignServer = (projectId: string) =>
  useServer((s) => s.projectId !== null && s.projectId !== projectId);
export const isServerOn = () => useServer.getState().state !== "off";

const ERROR_LINE = /Could not load|Error occurred|Exception|Caused by|Failed to load|error:/i;

const buffer = createLineBuffer((lines) =>
  useServer.setState((s) => ({
    log: appendLines(s.log, lines),
    errors: s.errors + lines.filter((l) => l.kind === "err" && ERROR_LINE.test(l.text)).length,
  })),
);
export const handleServerLog = ({ line, kind }: LogLine) => buffer.push(line, kind);

export function handleServerState(next: ServerState) {
  const before = useServer.getState().state;
  const { active } = useRun.getState();
  // Claude startet den Server selbst, ohne den Knopf in der Oberfläche
  if (before === "off" && next.state === "work" && active?.kind === "chat")
    beginServer(active.projectId, getSettings().srvPort, next.text);
  useServer.setState(next);
  if (next.state === "on" && before !== "on") toast.success("Der Testserver läuft");
  if (next.state !== "off") return;
  buffer.flush();
  if (next.crashed)
    showBanner({
      type: "error",
      text: next.text || "Der Testserver wurde beendet.",
      action: { id: "server", label: "Ansehen" },
    });
}

/** Neuer Start: leert das Log und merkt sich das Projekt. */
export function beginServer(projectId: string, port: number, text: string) {
  buffer.clear();
  useServer.setState({
    state: "work",
    text,
    pct: -1,
    crashed: false,
    projectId,
    port,
    log: [],
    errors: 0,
  });
}

/** Der Start wurde abgebrochen (ohne Grund) oder ist fehlgeschlagen. */
export const abandonServer = (reason = "") =>
  useServer.setState({ state: "off", text: reason, pct: -1, crashed: reason !== "" });

export async function stopServer(): Promise<void> {
  if (!inApp || !isServerOn()) return;
  try {
    await host.stopServer();
    // Falls das Ereignis noch unterwegs ist oder der Server gar nicht lief
    if (isServerOn()) abandonServer();
  } catch (error) {
    toast.error(`Stoppen fehlgeschlagen: ${toHostError(error).message}`);
  }
}

export async function sendCommand(input: string): Promise<void> {
  const text = input
    .replace(/[\r\n]+/g, " ")
    .trim()
    .replace(/^\//, "")
    .trim();
  if (!text || useServer.getState().state !== "on") return;
  buffer.push(`> ${text}`, "cmd");
  try {
    await host.sendServerCommand(text);
  } catch (error) {
    toast.error(`Befehl nicht gesendet: ${toHostError(error).message}`);
  }
}

/** Macht den Spieler zum Operator und merkt sich den Namen. */
export function makeOperator(name: string) {
  if (!name.trim()) return;
  if (setSetting("mcName", name)) void sendCommand(`op ${name.trim()}`);
}

const PROBLEM_CHARS = 11_000;
/** Ausschnitt rund um den ersten Fehler, ohne Fehler das Ende des Logs. */
export function serverProblem(): string {
  buffer.flush();
  const { log } = useServer.getState();
  const first = log.findIndex((l) => l.kind === "err");
  if (first < 0)
    return log
      .map((l) => l.text)
      .join("\n")
      .slice(-PROBLEM_CHARS);
  return log
    .slice(Math.max(0, first - 5), first + 90)
    .map((l) => l.text)
    .join("\n")
    .slice(0, PROBLEM_CHARS);
}
