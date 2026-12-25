import { ArrowUp, Mic, Square } from "lucide-react";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import { hasVoice, useVoice } from "@/features/voice/use-voice";
import { cn } from "@/lib/utils";
import { setDraftText, useDraft } from "@/stores/composer";
import { sendMessage } from "@/stores/flows/chat";
import { stopRun, useIsRunning } from "@/stores/run";
import { AttachMenu } from "./attach-menu";
import { DraftAttachments } from "./draft-attachments";

export function Composer({ projectId }: { projectId: string }) {
  const { text, attachments } = useDraft(projectId);
  const running = useIsRunning();
  const voice = useVoice(projectId);

  const send = () => {
    voice.cancel();
    void sendMessage();
  };

  return (
    <div className="mx-auto w-full max-w-3xl shrink-0 px-3 pb-3">
      <InputGroup className="rounded-xl bg-card dark:bg-card">
        {attachments.length > 0 && (
          <InputGroupAddon align="block-start">
            <DraftAttachments projectId={projectId} attachments={attachments} />
          </InputGroupAddon>
        )}
        <InputGroupTextarea
          aria-label="Nachricht"
          placeholder="Beschreibe eine Funktion oder einen Fehler"
          className="max-h-48 min-h-14 px-3.5 pt-3 [scrollbar-width:thin]"
          value={text}
          onChange={(event) => setDraftText(projectId, event.target.value)}
          onKeyDown={(event) => {
            // Enter bestätigt bei IME-Eingabe nur das Zeichen
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            send();
          }}
        />
        <InputGroupAddon align="block-end" className="gap-1">
          <AttachMenu projectId={projectId} />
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
          {running ? (
            <InputGroupButton
              size="icon-sm"
              variant="secondary"
              aria-label="Stoppen"
              title="Stoppen (Strg .)"
              className="ml-auto rounded-full"
              onClick={() => void stopRun()}
            >
              <Square className="size-3 fill-current" />
            </InputGroupButton>
          ) : (
            <InputGroupButton
              size="icon-sm"
              variant="default"
              aria-label="Senden"
              title="Senden (Enter)"
              className="ml-auto rounded-full"
              disabled={!text.trim() && !attachments.length}
              onClick={send}
            >
              <ArrowUp />
            </InputGroupButton>
          )}
        </InputGroupAddon>
      </InputGroup>
    </div>
  );
}
