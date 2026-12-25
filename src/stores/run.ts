import { toast } from "sonner";
import { create } from "zustand";
import type { Project } from "@/domain/project";
import type { LogKind } from "@/lib/host";
import { abortError, isAbort } from "./abort";
import { appendLines, createLineBuffer, type LogEntry } from "./log-lines";
import { addMessage, getProject } from "./projects";

export type StepId = "plan" | "code" | "review" | "build" | "fix" | "done";
export type StepState = "wait" | "active" | "done" | "error" | "skip";
export type Steps = Record<StepId, StepState>;
export const STEPS: { id: StepId; label: string }[] = [
  { id: "plan", label: "Planen" },
  { id: "code", label: "Coden" },
  { id: "review", label: "Selbst prüfen" },
  { id: "build", label: "Bauen" },
  { id: "fix", label: "Fehler beheben" },
  { id: "done", label: "Fertig" },
];

export type Artifact = { name: string; size: number } & (
  | { native: true }
  /** data: fertige ZIP-Datei. usable: direkt verwendbar, sonst nur Quellcode */
  | { native: false; data: Uint8Array; usable: boolean }
);

/** Ausgabe des letzten oder laufenden Vorgangs. */
export type RunView = {
  steps: Steps;
  console: LogEntry[];
  consoleState: "idle" | "checking" | "building" | "error";
  artifact: Artifact | null;
  /** Antwort, die gerade geschrieben wird */
  live: { text: string; src: string } | null;
};
export type RunKind = "chat" | "build" | "test";
type RunState = {
  active: { kind: RunKind; label: string; projectId: string } | null;
  /** Projekt, zu dem `view` gehört */
  projectId: string | null;
  view: RunView;
};

const WAITING: Steps = {
  plan: "wait",
  code: "wait",
  review: "wait",
  build: "wait",
  fix: "wait",
  done: "wait",
};
const EMPTY_VIEW: RunView = {
  steps: WAITING,
  console: [],
  consoleState: "idle",
  artifact: null,
  live: null,
};

export const useRun = create<RunState>()(() => ({
  active: null,
  projectId: null,
  view: EMPTY_VIEW,
}));

export const isRunning = () => useRun.getState().active !== null;
export const useIsRunning = () => useRun((s) => s.active !== null);
/** Schritte, Konsole und Ergebnis eines Projekts. Andere Projekte sehen eine leere Ansicht. */
export const useRunView = (projectId: string | null) =>
  useRun((s) => (projectId !== null && s.projectId === projectId ? s.view : EMPTY_VIEW));
/** Läuft gerade etwas an genau diesem Projekt? Dann ist der Editor nur lesbar. */
export const isProjectBusy = (projectId: string) =>
  useRun.getState().active?.projectId === projectId;
export const useProjectBusy = (projectId: string | null) =>
  useRun((s) => projectId !== null && s.active?.projectId === projectId);

const setView = (change: Partial<RunView>) =>
  useRun.setState((s) => ({ view: { ...s.view, ...change } }));
const consoleBuffer = createLineBuffer((lines) =>
  setView({ console: appendLines(useRun.getState().view.console, lines) }),
);

export function clearConsole() {
  consoleBuffer.clear();
  setView({ console: [], ...(isRunning() ? {} : { consoleState: "idle" }) });
}

/** Zugriff eines Ablaufs auf sein Projekt und seine Anzeige. */
export type Run = {
  projectId: string;
  signal: AbortSignal;
  /** Aktueller Stand des Projekts. Bricht den Ablauf ab, wenn es gelöscht wurde. */
  project: () => Project;
  /** Ändert die genannten Schritte. */
  steps: (change: Partial<Steps>) => void;
  /** Setzt alle nicht genannten Schritte zurück. */
  resetSteps: (steps: Partial<Steps>) => void;
  log: (text: string, kind?: LogKind) => void;
  view: (change: Partial<RunView>) => void;
};

let controller: AbortController | null = null;
let finished: Promise<unknown> = Promise.resolve();

const replaceActive = (steps: Steps, state: StepState): Steps => {
  const next = { ...steps };
  for (const { id } of STEPS) if (next[id] === "active") next[id] = state;
  return next;
};

function finish(projectId: string, error: unknown) {
  const { view } = useRun.getState();
  const aborted = isAbort(error);
  const message = error instanceof Error ? error.message : String(error);
  if (getProject(projectId))
    addMessage(projectId, { role: "ai", text: aborted ? "Gestoppt." : `Fehler: ${message}` });
  if (aborted) consoleBuffer.push("Abgebrochen", "warn");
  setView({
    live: null,
    steps: replaceActive(view.steps, aborted ? "skip" : "error"),
    consoleState: aborted ? "idle" : "error",
  });
}

export const BUSY_MESSAGE = "Bitte warte oder stoppe zuerst den laufenden Vorgang";

/**
 * Startet den einzigen laufenden Vorgang. Läuft schon einer, passiert außer einem Hinweis nichts.
 * Fehler und Abbruch landen im Chat des Projekts, das den Vorgang gestartet hat.
 */
export async function startRun(
  { kind, label, projectId }: { kind: RunKind; label: string; projectId: string },
  flow: (run: Run) => Promise<void>,
): Promise<void> {
  if (isRunning()) {
    toast.info(BUSY_MESSAGE);
    return;
  }
  const current = new AbortController();
  controller = current;
  const { signal } = current;
  useRun.setState((s) => ({
    active: { kind, label, projectId },
    projectId,
    view: s.projectId === projectId ? s.view : EMPTY_VIEW,
  }));

  const work = (async () => {
    try {
      await flow({
        projectId,
        signal,
        project() {
          const project = getProject(projectId);
          if (signal.aborted || !project) throw abortError();
          return project;
        },
        steps: (change) => setView({ steps: { ...useRun.getState().view.steps, ...change } }),
        resetSteps: (steps) => setView({ steps: { ...WAITING, ...steps } }),
        log: consoleBuffer.push,
        view: setView,
      });
    } catch (error) {
      finish(projectId, signal.aborted ? abortError() : error);
    } finally {
      consoleBuffer.flush();
      controller = null;
      useRun.setState({ active: null });
    }
  })();
  finished = work;
  await work;
}

/** Bricht den laufenden Vorgang ab und wartet, bis er wirklich beendet ist. */
export async function stopRun(): Promise<void> {
  controller?.abort();
  await finished;
}
