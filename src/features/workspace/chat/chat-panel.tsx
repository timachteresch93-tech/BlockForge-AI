import { ArrowDown } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import type { Project } from "@/domain/project";
import { useRunView } from "@/stores/run";
import { useSettings } from "@/stores/settings";
import { RunSteps } from "../run-steps";
import { Composer } from "./composer";
import { EmptyChat } from "./empty-chat";
import { LiveMessage, Message } from "./message";
import { useFileDrop } from "./use-file-drop";
import { useStickToEnd } from "./use-stick-to-end";

export function ChatPanel({ project }: { project: Project }) {
  const chatFont = useSettings((s) => s.chatFont);
  const { live } = useRunView(project.id);
  const { scroller, content, atEnd, scrollToEnd } = useStickToEnd();
  const dragging = useFileDrop(project.id);
  const empty = !project.chat.length && !live;

  // Nach dem Senden immer zur eigenen Nachricht
  const lastMessage = project.chat.at(-1);
  const sentId = lastMessage?.role === "user" ? lastMessage.id : null;
  useEffect(() => {
    if (sentId) scrollToEnd();
  }, [sentId, scrollToEnd]);

  return (
    <section aria-label="Chat" className="relative flex h-full min-w-0 flex-col">
      <RunSteps projectId={project.id} />
      <div className="relative min-h-0 flex-1">
        <div ref={scroller} className="h-full overflow-y-auto [scrollbar-width:thin]">
          <div
            ref={content}
            className="mx-auto flex min-h-full max-w-3xl flex-col"
            style={{ fontSize: `${chatFont / 16}rem` }}
          >
            {empty ? (
              <EmptyChat project={project} />
            ) : (
              <div className="grid grid-cols-[minmax(0,1fr)] gap-6 px-4 py-5">
                <div
                  role="log"
                  aria-label="Verlauf"
                  className="grid grid-cols-[minmax(0,1fr)] gap-6"
                >
                  {project.chat.map((message) => (
                    <Message key={message.id} message={message} />
                  ))}
                </div>
                {live && <LiveMessage {...live} />}
              </div>
            )}
          </div>
        </div>
        {!atEnd && (
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Zum Ende springen"
            className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full shadow-md dark:bg-popover"
            onClick={scrollToEnd}
          >
            <ArrowDown />
          </Button>
        )}
      </div>
      <Composer projectId={project.id} />
      {dragging && (
        <div className="pointer-events-none absolute inset-2 z-10 flex flex-col items-center justify-center gap-1 rounded-xl border-2 border-primary border-dashed bg-background/90 text-center">
          <p className="font-medium text-sm">Hier ablegen</p>
          <p className="text-muted-foreground text-xs">Bilder, Textdateien oder ein ZIP</p>
        </div>
      )}
    </section>
  );
}
