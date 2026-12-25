import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { getDraft, setDraftText } from "@/stores/composer";
import { confirm } from "@/stores/dialogs";
import { getSettings, setSetting } from "@/stores/settings";

/** Der Teil der Web Speech API, den TypeScript noch nicht kennt. */
type Recognition = {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: SpeechRecognitionResultList }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

const Speech: (new () => Recognition) | undefined =
  Reflect.get(globalThis, "SpeechRecognition") ??
  Reflect.get(globalThis, "webkitSpeechRecognition");
export const hasVoice = Speech !== undefined;

const askConsent = async () =>
  getSettings().voice ||
  ((await confirm({
    title: "Spracheingabe erlauben?",
    body: "Deine Aufnahme wird zur Erkennung an den Anbieter des Browsers gesendet, etwa Microsoft oder Google. Du kannst die Erlaubnis jederzeit in den Einstellungen unter „Datenschutz“ zurücknehmen.",
    confirmLabel: "Erlauben",
  })) &&
    setSetting("voice", true));

const ERRORS: Record<string, string> = {
  "not-allowed": "Das Mikrofon wurde nicht freigegeben",
  "audio-capture": "Es wurde kein Mikrofon gefunden",
  "no-speech": "Ich habe nichts gehört",
};

/** Schreibt Gesprochenes hinter den vorhandenen Text im Eingabefeld. */
export function useVoice(projectId: string) {
  const [listening, setListening] = useState(false);
  const active = useRef<Recognition | null>(null);

  const cancel = () => {
    active.current?.abort();
    active.current = null;
    setListening(false);
  };
  useEffect(
    () => () => {
      active.current?.abort();
      active.current = null;
    },
    [],
  );

  const toggle = async () => {
    if (active.current) return active.current.stop();
    if (!Speech || !(await askConsent())) return;
    const recognition = new Speech();
    const { text } = getDraft(projectId);
    const base = text && !/\s$/.test(text) ? `${text} ` : text;
    recognition.lang = "de-DE";
    recognition.interimResults = true;
    recognition.onresult = ({ results }) => {
      if (active.current !== recognition) return;
      setDraftText(projectId, base + [...results].map((r) => r[0]?.transcript ?? "").join(""));
    };
    recognition.onerror = ({ error }) => {
      if (error !== "aborted")
        toast.error(ERRORS[error] ?? "Die Spracheingabe ist hier nicht verfügbar");
    };
    recognition.onend = () => {
      if (active.current !== recognition) return;
      active.current = null;
      setListening(false);
    };
    active.current = recognition;
    setListening(true);
    recognition.start();
  };

  return { listening, toggle, cancel };
}
