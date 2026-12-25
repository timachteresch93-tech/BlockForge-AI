import { Gpu, HardDrive } from "lucide-react";
import { formatGb, GIB } from "@/domain/format";
import type { PcInfo as Pc } from "@/lib/host";

export function PcInfo({ pc: { gpu, vram, free } }: { pc: Pc }) {
  return (
    <dl className="mb-4 flex flex-wrap gap-x-6 gap-y-2 text-muted-foreground text-sm [&_svg]:size-4 [&_svg]:shrink-0">
      {gpu && (
        <div className="flex min-w-0 items-center gap-2">
          <dt>
            <Gpu aria-label="Grafikkarte" />
          </dt>
          <dd className="truncate">
            {gpu}
            {vram > 0 && `, ${Math.round(vram / GIB)} GB Grafikspeicher`}
          </dd>
        </div>
      )}
      {free > 0 && (
        <div className="flex items-center gap-2">
          <dt>
            <HardDrive aria-label="Speicherplatz" />
          </dt>
          <dd>{formatGb(free / GIB)} frei</dd>
        </div>
      )}
    </dl>
  );
}
