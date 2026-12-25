import { openUrl } from "@tauri-apps/plugin-opener";
import { ExternalLink } from "lucide-react";
import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { inApp } from "@/lib/host";
import { type ConfirmRequest, type PromptRequest, useCurrentDialog } from "@/stores/dialogs";

/** Zeigt die Rückfragen, die Stores über `confirm` und `prompt` stellen. */
export function DialogHost() {
  const dialog = useCurrentDialog();
  if (!dialog) return null;
  return dialog.kind === "confirm" ? (
    <ConfirmDialog key={dialog.id} request={dialog.request} answer={dialog.answer} />
  ) : (
    <PromptDialog key={dialog.id} request={dialog.request} answer={dialog.answer} />
  );
}

const openLink = (url: string) =>
  inApp ? void openUrl(url) : void window.open(url, "_blank", "noopener");

function ConfirmDialog({
  request: { title, body, confirmLabel = "OK", danger, link },
  answer,
}: {
  request: ConfirmRequest;
  answer: (value: boolean) => void;
}) {
  return (
    <AlertDialog open onOpenChange={(open) => !open && answer(false)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription className="whitespace-pre-line">{body}</AlertDialogDescription>
        </AlertDialogHeader>
        {link && (
          <Button
            variant="link"
            className="h-auto justify-start p-0"
            onClick={() => openLink(link.url)}
          >
            {link.label}
            <ExternalLink />
          </Button>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Abbrechen</AlertDialogCancel>
          <AlertDialogAction
            variant={danger ? "destructive" : "default"}
            onClick={() => answer(true)}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function PromptDialog({
  request: { title, value: initial = "", hint, confirmLabel = "OK", submit },
  answer,
}: {
  request: PromptRequest;
  answer: (value: string | null) => void;
}) {
  const [value, setValue] = useState(initial);
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <Dialog open onOpenChange={(open) => !open && answer(null)}>
      <DialogContent aria-describedby={hint ? undefined : ""}>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const error = submit?.(value) ?? null;
            setProblem(error);
            if (!error) answer(value);
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {hint && <DialogDescription>{hint}</DialogDescription>}
          </DialogHeader>
          <Input
            autoFocus
            aria-label={title}
            value={value}
            maxLength={200}
            aria-invalid={problem !== null}
            onChange={(event) => {
              setValue(event.target.value);
              setProblem(null);
            }}
            onFocus={(event) => event.target.select()}
          />
          {problem && (
            <p role="alert" className="text-destructive text-sm">
              {problem}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => answer(null)}>
              Abbrechen
            </Button>
            <Button type="submit">{confirmLabel}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
