import { Download, MonitorDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { serverProperties, startBat, usesServerProperties } from "@/domain/server-plan";
import type { SoftwareId } from "@/domain/software";
import { saveFile } from "@/stores/save-file";
import { getSettings } from "@/stores/settings";

/** Kein eigener Testserver möglich: Dateien für einen selbst betriebenen Server anbieten. */
export function ServerFiles({ software, reason }: { software: SoftwareId; reason: string }) {
  return (
    <Empty className="rounded-xl border">
      <EmptyHeader className="max-w-md">
        <EmptyMedia variant="icon">
          <MonitorDown />
        </EmptyMedia>
        <EmptyTitle>Hier nicht verfügbar</EmptyTitle>
        <EmptyDescription>{reason}</EmptyDescription>
      </EmptyHeader>
      {usesServerProperties(software) && (
        <EmptyContent className="max-w-md flex-row flex-wrap justify-center gap-2">
          <Button
            variant="outline"
            onClick={() => void saveFile("server.properties", serverProperties(getSettings()))}
          >
            <Download />
            server.properties
          </Button>
          <Button
            variant="outline"
            onClick={() => void saveFile("start.bat", startBat(getSettings().srvRam))}
          >
            <Download />
            start.bat
          </Button>
        </EmptyContent>
      )}
    </Empty>
  );
}
