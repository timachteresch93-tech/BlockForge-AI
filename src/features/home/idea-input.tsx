import { useNavigate } from "@tanstack/react-router";
import { ArrowUp, Mic } from "lucide-react";
import { type KeyboardEvent, useEffect, useRef } from "react";
import { SoftwareLogo } from "@/components/software-logo";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupText,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import { parseIdea } from "@/domain/home-intent";
import { hasVoice, useVoice } from "@/features/workspace/chat/use-voice";
import { cn } from "@/lib/utils";
import { clearDraft, setDraftText, useDraft } from "@/stores/composer";
import { startFromIdea } from "@/stores/flows/project";
import { useSettings } from "@/stores/settings";
import { ImportButton } from "./import-button";

/** Entwurf ohne Projekt. Dadurch bleibt die Idee beim Wechsel der Seite stehen. */
const DRAFT = "startseite";

export function IdeaInput() {
  const { text } = useDraft(DRAFT);
  const voice = useVoice(DRAFT);
  const field = useRef<HTMLTextAreaElement>(null);
  const navigate = useNavigate();

  useEffect(() => field.current?.focus({ preventScroll: true }), []);

  const start = () => {
    voice.cancel();
    if (!startFromIdea(text)) return field.current?.focus();
    clearDraft(DRAFT);
    void navigate({ to: "/workspace" });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    // Während einer IME-Eingabe bestätigt Enter nur das Wort
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    start();
  };

  return (
    <InputGroup className="rounded-2xl bg-card shadow-lg shadow-primary/5 dark:bg-card">
      <InputGroupTextarea
        ref={field}
        rows={3}
        value={text}
        aria-label="Deine Projektidee"
        placeholder="Zum Beispiel: Homes-System mit /sethome und /home für Paper 26.3"
        className="max-h-64 min-h-24 overflow-y-auto px-5 pt-4 text-base md:text-base"
        onChange={(event) => {
          voice.cancel();
          setDraftText(DRAFT, event.target.value);
        }}
        onKeyDown={onKeyDown}
      />
      <InputGroupAddon align="block-end" className="px-3 pb-3">
        <ImportButton variant="ghost" size="sm" />
        <DetectedPlatform text={text} />
        {hasVoice && (
          <InputGroupButton
            size="icon-sm"
            aria-label={voice.listening ? "Spracheingabe beenden" : "Spracheingabe"}
            title={voice.listening ? "Spracheingabe beenden" : "Spracheingabe"}
            aria-pressed={voice.listening}
            className={cn(voice.listening && "animate-pulse text-destructive")}
            onClick={() => void voice.toggle()}
          >
            <Mic />
          </InputGroupButton>
        )}
        <InputGroupButton
          variant="default"
          size="icon-sm"
          className="size-9 rounded-full"
          aria-label="Projekt starten"
          title="Projekt starten (Enter)"
          disabled={!text.trim()}
          onClick={start}
        >
          <ArrowUp />
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  );
}

/** Zeigt schon beim Tippen, wofür das Projekt angelegt wird. */
function DetectedPlatform({ text }: { text: string }) {
  const defSw = useSettings((s) => s.defSw);
  const defVer = useSettings((s) => s.defVer);
  const { sw, ver } = parseIdea(text, { defSw, defVer });
  return (
    <InputGroupText
      className="ml-auto font-normal text-xs"
      title="Schreib eine andere Software oder Version in deine Idee, um das zu ändern."
    >
      <SoftwareLogo software={sw} />
      {sw} {ver}
    </InputGroupText>
  );
}
