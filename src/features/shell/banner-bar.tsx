import { useNavigate } from "@tanstack/react-router";
import { CircleCheck, OctagonX, TriangleAlert, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { startEngine } from "@/stores/ai";
import { type Banner, type BannerAction, hideBanner, useBanner } from "@/stores/banner";
import { openArtifact } from "@/stores/flows/build";
import { exportBackup } from "@/stores/flows/data";
import { flush, hasSaveProblem, usePersistence } from "@/stores/persistence";

const STYLE: Record<Banner["type"], string> = {
  ok: "bg-success/10 text-success",
  warn: "bg-warning/10 text-warning",
  error: "bg-destructive/10 text-destructive",
};
const ICON = { ok: CircleCheck, warn: TriangleAlert, error: OctagonX };

/** Bleibt stehen, bis wieder gespeichert werden konnte. */
export function SaveProblemBar() {
  const problem = usePersistence((s) => (hasSaveProblem(s) ? s.message : null));
  if (!problem) return null;
  return (
    <div
      role="alert"
      className={cn("flex shrink-0 items-center gap-3 border-b px-4 py-2 text-sm", STYLE.error)}
    >
      <OctagonX className="size-4 shrink-0" />
      <span className="min-w-0 flex-1" data-selectable>
        Deine Änderungen sind nicht gespeichert: {problem}
      </span>
      <Button
        size="sm"
        variant="outline"
        className="text-foreground"
        onClick={() => void exportBackup()}
      >
        Sicherung exportieren
      </Button>
      <Button size="sm" variant="outline" className="text-foreground" onClick={() => void flush()}>
        Erneut versuchen
      </Button>
    </div>
  );
}

export function BannerBar() {
  const banner = useBanner();
  const navigate = useNavigate();
  if (!banner) return null;
  const Icon = ICON[banner.type];

  const run = (action: BannerAction) => {
    if (action === "artifact") return void openArtifact();
    hideBanner();
    if (action === "restart-ai") return void startEngine();
    void navigate({ to: `/${action}` });
  };

  return (
    <div
      role={banner.type === "error" ? "alert" : "status"}
      className={cn(
        "flex shrink-0 items-center gap-3 border-b px-4 py-2 text-sm",
        STYLE[banner.type],
      )}
    >
      <Icon className="size-4 shrink-0" />
      <span className="min-w-0 flex-1" data-selectable>
        {banner.text}
      </span>
      {banner.action && (
        <Button
          size="sm"
          variant="outline"
          className="text-foreground"
          onClick={() => banner.action && run(banner.action.id)}
        >
          {banner.action.label}
        </Button>
      )}
      <Button size="icon-sm" variant="ghost" aria-label="Hinweis schließen" onClick={hideBanner}>
        <X />
      </Button>
    </div>
  );
}
