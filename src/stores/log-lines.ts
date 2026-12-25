import type { LogKind } from "@/lib/host";

export type LogEntry = { id: number; ts: number; text: string; kind: LogKind | "cmd" };
export const MAX_LOG_LINES = 3000;

let nextId = 1;
export const logEntry = (text: string, kind: LogEntry["kind"] = ""): LogEntry => ({
  id: nextId++,
  ts: Date.now(),
  text,
  kind,
});

export const appendLines = (lines: LogEntry[], added: LogEntry[]) =>
  [...lines, ...added].slice(-MAX_LOG_LINES);

/** Sammelt Zeilen und gibt sie gebündelt weiter, damit viel Ausgabe die Oberfläche nicht bremst. */
export function createLineBuffer(deliver: (lines: LogEntry[]) => void, delay = 100) {
  let pending: LogEntry[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  const flush = () => {
    clearTimeout(timer);
    timer = undefined;
    if (!pending.length) return;
    const lines = pending;
    pending = [];
    deliver(lines);
  };
  return {
    push(text: string, kind?: LogEntry["kind"]) {
      pending.push(logEntry(text, kind));
      timer ??= setTimeout(flush, delay);
    },
    flush,
    clear() {
      clearTimeout(timer);
      timer = undefined;
      pending = [];
    },
  };
}
