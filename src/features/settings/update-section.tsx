import { CircleCheck, Download, RefreshCw } from "lucide-react";
import Markdown from "react-markdown";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { installUpdate, useInstall, useUpdateCheck } from "@/features/updates/updater";
import { inApp } from "@/lib/host";
import { useIsRunning } from "@/stores/run";
import { Row, Section } from "./rows";

type Update = NonNullable<ReturnType<typeof useUpdateCheck>["data"]>;

/** In der Entwicklung gibt es nichts zu aktualisieren. */
const canUpdate = inApp && !import.meta.env.DEV;

function AvailableUpdate({ update }: { update: Update }) {
  const { running: installing, progress, error } = useInstall();
  const running = useIsRunning();
  return (
    <div className="flex flex-col gap-3 px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium">Version {update.version} ist da</p>
          <p className="text-muted-foreground">
            {running && !installing
              ? "Warte, bis der laufende Vorgang fertig ist."
              : "Die App startet danach neu. Deine Projekte bleiben erhalten."}
          </p>
        </div>
        <Button disabled={installing || running} onClick={() => void installUpdate(update)}>
          <Download />
          {installing ? `Wird geladen, ${progress} %` : "Jetzt aktualisieren"}
        </Button>
      </div>
      {installing && <Progress value={progress} aria-label="Fortschritt des Updates" />}
      {error && (
        <p role="alert" className="text-destructive">
          Das Update konnte nicht installiert werden: {error}
        </p>
      )}
      {update.body && (
        <div
          className="max-h-60 overflow-y-auto rounded-lg bg-muted/50 px-4 py-3 text-muted-foreground leading-relaxed [&_h3]:font-medium [&_h3]:text-foreground [&_li]:ml-4 [&_li]:list-disc"
          data-selectable
        >
          <Markdown>{update.body}</Markdown>
        </div>
      )}
    </div>
  );
}

export function UpdateSection() {
  const { data: update, isFetching, isError, isSuccess, refetch } = useUpdateCheck();

  const status = () => {
    if (!canUpdate) return "Updates gibt es nur in der installierten App.";
    if (isFetching) return "Es wird gesucht.";
    if (isError) return "Die Suche hat nicht geklappt. Prüfe deine Internetverbindung.";
    if (update) return "Es gibt eine neue Version.";
    return isSuccess ? "Du hast die neueste Version." : "Noch nicht gesucht.";
  };

  return (
    <Section title="Updates">
      <Row
        label="Neue Version suchen"
        description={
          <span role="status" className="inline-flex items-center gap-1.5">
            {isSuccess && !update && !isFetching && <CircleCheck className="size-4 text-success" />}
            {status()}
          </span>
        }
      >
        <Button
          variant="outline"
          disabled={!canUpdate || isFetching}
          onClick={() => void refetch()}
        >
          {isFetching ? <Spinner /> : <RefreshCw />}
          Suchen
        </Button>
      </Row>
      {update && <AvailableUpdate update={update} />}
    </Section>
  );
}
