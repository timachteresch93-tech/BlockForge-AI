import { Paperclip } from "lucide-react";
import { memo } from "react";
import { toast } from "sonner";
import icon from "@/assets/icon.png";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { baseName, type ChatAttachment, type ChatMessage } from "@/domain/project";
import { getCurrentProject, selectFile } from "@/stores/projects";
import { FileIcon } from "../files/file-icon";
import { setTab } from "../view-state";
import { Markdown } from "./markdown";

export const Message = memo(function Message({ message }: { message: ChatMessage }) {
  if (message.role === "user") return <UserMessage message={message} />;
  return (
    <AiMessage text={message.text} src={message.src}>
      {message.changed.length > 0 && <ChangedFiles paths={message.changed} />}
    </AiMessage>
  );
});

/** Antwort, die gerade geschrieben wird. */
export const LiveMessage = ({ text, src }: { text: string; src: string }) => (
  <div aria-busy>
    <AiMessage text={text} src={src}>
      <span aria-hidden className="mt-2 flex gap-1">
        {[0, 150, 300].map((delay) => (
          <span
            key={delay}
            className="size-1.5 animate-pulse rounded-full bg-primary"
            style={{ animationDelay: `${delay}ms` }}
          />
        ))}
      </span>
    </AiMessage>
  </div>
);

function UserMessage({ message: { text, atts } }: { message: ChatMessage }) {
  return (
    <div className="flex flex-col items-end gap-2 pl-8">
      {atts.length > 0 && (
        <div className="flex flex-wrap justify-end gap-2">
          {atts.map((attachment, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: gesendete Anhänge ändern sich nicht mehr
            <SentAttachment key={index} attachment={attachment} />
          ))}
        </div>
      )}
      <p
        data-selectable
        className="max-w-full whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-secondary px-3.5 py-2 leading-relaxed"
      >
        {text}
      </p>
    </div>
  );
}

function SentAttachment({ attachment: { name, thumb } }: { attachment: ChatAttachment }) {
  if (thumb)
    return <img src={thumb} alt={name} title={name} className="max-h-36 rounded-lg border" />;
  return (
    <Badge variant="outline" className="max-w-56 font-mono" title={name}>
      <Paperclip />
      <span className="truncate">{baseName(name)}</span>
    </Badge>
  );
}

function AiMessage({
  text,
  src,
  children,
}: {
  text: string;
  src: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex gap-3">
      <img src={icon} alt="" className="mt-0.5 size-6 shrink-0" />
      <div className="min-w-0 flex-1">
        {src && <div className="mb-1 text-muted-foreground text-xs">{src}</div>}
        <Markdown text={text} />
        {children}
      </div>
    </div>
  );
}

function showChanges(path: string) {
  if (getCurrentProject()?.files[path] === undefined) {
    toast.info("Diese Datei gibt es nicht mehr");
    return;
  }
  selectFile(path);
  setTab("changes");
}

function ChangedFiles({ paths }: { paths: string[] }) {
  return (
    <ul
      aria-label="Geänderte Dateien"
      className="mt-3 flex max-h-32 flex-wrap gap-1.5 overflow-y-auto [scrollbar-width:thin]"
    >
      {paths.map((path) => (
        <li key={path} className="max-w-full">
          <Button
            variant="outline"
            size="xs"
            title={`Änderungen in ${path} ansehen`}
            className="max-w-full font-mono font-normal"
            onClick={() => showChanges(path)}
          >
            <FileIcon path={path} className="text-primary" />
            <span className="truncate">{baseName(path)}</span>
          </Button>
        </li>
      ))}
    </ul>
  );
}
