import { useQuery } from "@tanstack/react-query";
import { getVersion } from "@tauri-apps/api/app";
import { openUrl } from "@tauri-apps/plugin-opener";
import { Copy, ExternalLink } from "lucide-react";
import github from "thesvg/github";
import logo from "@/assets/logo.png";
import { SvgIcon } from "@/components/svg-icon";
import { Button } from "@/components/ui/button";
import { isClaudeEngine } from "@/domain/claude";
import { formatGb, formatSize, GIB } from "@/domain/format";
import { DATA_DATE, MC, SOFTWARE_IDS } from "@/domain/software";
import { copyText } from "@/lib/copy-text";
import { inApp } from "@/lib/host";
import { useAi } from "@/stores/ai";
import { usePersistence } from "@/stores/persistence";
import { useProjects } from "@/stores/projects";
import { getSettings } from "@/stores/settings";
import { Row, RowValue, Section } from "./rows";
import { UpdateSection } from "./update-section";

const REPOSITORY = "https://github.com/timachteresch93-tech/BlockForge-AI";

const openLink = (url: string) =>
  inApp ? void openUrl(url) : void window.open(url, "_blank", "noopener");

/** Technische Angaben für Fehlermeldungen, ohne Projektinhalte und persönliche Daten. */
function diagnosis(version: string): string {
  const { aiMode, model, claudeModel, engine } = getSettings();
  const { info, reachable } = useAi.getState();
  const pc = info?.pc;
  return [
    `BlockForge AI ${version}`,
    `Versionsdaten: ${DATA_DATE}`,
    `KI: ${aiMode}, ${engine}, Modell ${isClaudeEngine(engine) ? claudeModel : model}, ${reachable ? "erreichbar" : "nicht erreichbar"}`,
    `Grafik: ${pc ? `${pc.gpu || "unbekannt"}, ${formatGb(pc.vram / GIB)}` : "unbekannt"}`,
    `Arbeitsspeicher: ${pc ? formatGb(pc.ram / GIB) : "unbekannt"}`,
    `Freier Speicherplatz: ${pc ? formatGb(pc.free / GIB) : "unbekannt"}`,
    `Oberfläche: ${navigator.userAgent}`,
    `Daten: ${formatSize(usePersistence.getState().bytes)}, ${useProjects.getState().projects.length} Projekte`,
  ].join("\n");
}

export function InfoTab() {
  const { data: version = inApp ? "" : "Browser-Vorschau" } = useQuery({
    queryKey: ["app-version"],
    queryFn: getVersion,
    enabled: inApp,
    staleTime: Number.POSITIVE_INFINITY,
  });
  return (
    <>
      {/* Die Schrift im Logo ist weiß, deshalb immer auf dunklem Grund */}
      <div className="dark flex flex-col items-center gap-3 rounded-xl border bg-background px-6 py-8 text-center">
        <img src={logo} alt="BlockForge AI" className="h-28" />
        <p className="text-muted-foreground text-sm">
          Minecraft-Mods und -Plugins mit KI bauen, von TimGHG64
        </p>
      </div>
      <Section>
        <Row label="Version">
          <RowValue>{version}</RowValue>
        </Row>
        <Row
          label="Minecraft-Daten"
          description={`${MC.length} Minecraft-Versionen und ${SOFTWARE_IDS.length} Plattformen.`}
        >
          <RowValue>Stand {DATA_DATE}</RowValue>
        </Row>
      </Section>
      <UpdateSection />
      <Section title="Hilfe">
        <Row label="GitHub" description="Quellcode, ältere Versionen und Fehlermeldungen.">
          <Button variant="outline" onClick={() => openLink(REPOSITORY)}>
            <SvgIcon svg={github.svg} />
            Öffnen
            <ExternalLink className="text-muted-foreground" />
          </Button>
        </Row>
        <Row
          label="Diagnose"
          description="Technische Angaben für Fehlermeldungen, ohne Projektinhalte und persönliche Daten."
        >
          <Button
            variant="outline"
            onClick={() => void copyText(diagnosis(version), "Diagnose kopiert")}
          >
            <Copy />
            Kopieren
          </Button>
        </Row>
      </Section>
      <p className="px-1 text-muted-foreground text-xs leading-relaxed">
        KEIN OFFIZIELLES MINECRAFT-PRODUKT. NICHT VON MOJANG ODER MICROSOFT GENEHMIGT ODER MIT
        MOJANG ODER MICROSOFT VERBUNDEN.
      </p>
    </>
  );
}
