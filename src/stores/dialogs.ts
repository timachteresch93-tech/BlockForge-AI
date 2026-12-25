import { create } from "zustand";
import { getSettings } from "./settings";

export type ConfirmRequest = {
  title: string;
  body: string;
  confirmLabel?: string;
  danger?: boolean;
  /** Weiterführender Link unter dem Text */
  link?: { label: string; url: string };
};
export type PromptRequest = {
  title: string;
  value?: string;
  hint?: string;
  confirmLabel?: string;
  /** Führt die Eingabe aus. Ein Fehlertext lässt den Dialog offen. */
  submit?: (value: string) => string | null;
};
export type DialogEntry =
  | { id: number; kind: "confirm"; request: ConfirmRequest; answer: (value: boolean) => void }
  | { id: number; kind: "prompt"; request: PromptRequest; answer: (value: string | null) => void };

/** Die Oberfläche zeigt immer den ersten Eintrag und ruft dessen `answer` auf. */
export const useDialogs = create<{ queue: DialogEntry[] }>()(() => ({ queue: [] }));
export const useCurrentDialog = () => useDialogs((s) => s.queue[0] ?? null);

let nextId = 1;
const remove = (id: number) =>
  useDialogs.setState((s) => ({ queue: s.queue.filter((d) => d.id !== id) }));
const add = (entry: DialogEntry) => useDialogs.setState((s) => ({ queue: [...s.queue, entry] }));

/** Fragt nach. Wird `signal` abgebrochen, schließt sich der Dialog mit „Nein“. */
export function confirm(request: ConfirmRequest, signal?: AbortSignal): Promise<boolean> {
  if (signal?.aborted) return Promise.resolve(false);
  return new Promise((resolve) => {
    const id = nextId++;
    const answer = (value: boolean) => {
      signal?.removeEventListener("abort", cancel);
      remove(id);
      resolve(value);
    };
    const cancel = () => answer(false);
    signal?.addEventListener("abort", cancel);
    add({ id, kind: "confirm", request, answer });
  });
}

/** Fragt einen Text ab. null = abgebrochen. */
export function prompt(request: PromptRequest): Promise<string | null> {
  return new Promise((resolve) => {
    const id = nextId++;
    const answer = (value: string | null) => {
      remove(id);
      resolve(value);
    };
    add({ id, kind: "prompt", request, answer });
  });
}

/** Löschfrage, die sich in den Einstellungen abschalten lässt. */
export const confirmDelete = (title: string, body: string): Promise<boolean> =>
  getSettings().confirmDelete
    ? confirm({ title, body, confirmLabel: "Löschen", danger: true })
    : Promise.resolve(true);
