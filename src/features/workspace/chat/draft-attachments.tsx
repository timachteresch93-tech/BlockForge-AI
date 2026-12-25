import { FolderInput, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type Attachment, baseName } from "@/domain/project";
import { removeAttachment } from "@/stores/composer";
import { askSaveAttachment } from "@/stores/flows/project";
import { FileIcon } from "../files/file-icon";

/** Anhänge, die mit der nächsten Nachricht gesendet werden. */
export function DraftAttachments({
  projectId,
  attachments,
}: {
  projectId: string;
  attachments: Attachment[];
}) {
  return (
    <ul
      aria-label="Anhänge"
      className="flex max-h-36 w-full flex-wrap gap-2 overflow-y-auto [scrollbar-width:thin]"
    >
      {attachments.map((attachment) => {
        const name = baseName(attachment.name);
        return (
          <li
            key={attachment.id}
            title={attachment.name}
            className="flex max-w-full items-center gap-1 rounded-lg border bg-background p-1 text-foreground"
          >
            {attachment.type === "image" ? (
              <img src={attachment.thumb} alt="" className="size-8 rounded-md object-cover" />
            ) : (
              <FileIcon path={name} className="mx-1 size-4 text-muted-foreground" />
            )}
            <span className="min-w-0 max-w-40 truncate px-1 font-normal text-xs">{name}</span>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={`${name} ins Projekt übernehmen`}
              title="Ins Projekt übernehmen"
              onClick={() => void askSaveAttachment(projectId, attachment)}
            >
              <FolderInput />
            </Button>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={`${name} entfernen`}
              title="Entfernen"
              onClick={() => removeAttachment(projectId, attachment.id)}
            >
              <X />
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
