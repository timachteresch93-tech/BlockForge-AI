import { Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { SoftwareLogo } from "@/components/software-logo";
import { serverPlan } from "@/domain/server-plan";
import { DATA_DATE, javaFor, OUTPUT_LABEL, SOFTWARE, type SoftwareId } from "@/domain/software";

export function ProjectSummary({ software, version }: { software: SoftwareId; version: string }) {
  const { output, open, note } = SOFTWARE[software];
  const java = javaFor(software, version);
  const plan = serverPlan({ sw: software, ver: version });

  return (
    <div className="space-y-4 text-sm">
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <SoftwareLogo software={software} className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate font-medium">{software}</p>
          <p className="font-mono text-muted-foreground text-xs">{version}</p>
        </div>
      </div>
      <dl className="space-y-2">
        <Row label="Ergebnis">{OUTPUT_LABEL[output]}</Row>
        <Row label="Java">{java ? `Java ${java}` : "Nicht nötig"}</Row>
        <Row label="Testserver">{plan.ok ? plan.name : "Nicht in der App"}</Row>
      </dl>
      {(note || open || !plan.ok) && (
        <ul className="space-y-2 border-t pt-4 text-muted-foreground text-xs leading-relaxed">
          {open && (
            <Hint icon={<TriangleAlert className="text-warning" />}>
              Unterstützung nicht offiziell geprüft. Schau vorher beim Anbieter nach, ob es{" "}
              {software} für {version} gibt.
            </Hint>
          )}
          {note && <Hint icon={<Info />}>{note}</Hint>}
          {!plan.ok && <Hint icon={<Info />}>{plan.error}</Hint>}
        </ul>
      )}
      <p className="text-muted-foreground text-xs">Versionsdaten vom {DATA_DATE}</p>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  );
}

function Hint({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex gap-2 [&_svg]:mt-0.5 [&_svg]:size-3.5 [&_svg]:shrink-0">
      {icon}
      <span>{children}</span>
    </li>
  );
}
