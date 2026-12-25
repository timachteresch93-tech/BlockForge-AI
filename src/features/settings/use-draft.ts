import { type KeyboardEvent, useEffect, useRef, useState } from "react";

/**
 * Eingabe, die erst bei Enter oder beim Verlassen übernommen wird.
 * `commit` liefert eine Fehlermeldung oder null. Ungültiges bleibt zum Korrigieren stehen.
 */
export function useDraft(value: string, commit: (text: string) => string | null) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const change = (text: string | null) => {
    setDraft(text);
    setError(null);
  };
  const apply = (text = draft) => {
    if (text === null) return;
    const problem = commit(text);
    setDraft(problem === null ? null : text);
    setError(problem);
  };

  // Wechselt jemand per Tastenkürzel die Seite, verlässt er das Feld ohne blur
  const pending = useRef<() => void>(() => {});
  pending.current = () => draft !== null && commit(draft);
  useEffect(() => () => pending.current(), []);

  return {
    error,
    change,
    apply,
    field: {
      value: draft ?? value,
      "aria-invalid": error !== null,
      onChange: (event: { target: { value: string } }) => change(event.target.value),
      onBlur: () => apply(),
      onKeyDown: (event: KeyboardEvent) => {
        if (event.key === "Escape") change(null);
        if (event.key === "Enter" && event.currentTarget instanceof HTMLInputElement) {
          // Sonst beantwortet derselbe Tastendruck gleich eine Rückfrage, die `commit` öffnet
          event.preventDefault();
          apply();
        }
      },
    },
  };
}
