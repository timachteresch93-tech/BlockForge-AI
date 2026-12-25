import { Link } from "@tanstack/react-router";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { describeAi, type AiStatus as Status, useAi } from "@/stores/ai";
import { useRun } from "@/stores/run";
import { useSettings } from "@/stores/settings";

const DOT: Record<Status["tone"], string> = {
  ready: "bg-success",
  busy: "bg-primary animate-pulse",
  off: "bg-warning",
  missing: "bg-destructive",
};

export function AiStatus() {
  const ai = useAi();
  const settings = useSettings();
  const active = useRun((s) => s.active);
  const { label, tone } = active
    ? { label: active.label, tone: "busy" as const }
    : describeAi(ai, settings);

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton asChild tooltip={label} className="text-muted-foreground text-xs">
          <Link to={active ? "/workspace" : "/setup"}>
            <span className="flex size-4 shrink-0 items-center justify-center">
              <span className={cn("size-2 rounded-full", DOT[tone])} />
            </span>
            <span className="truncate" aria-live="polite">
              {label}
            </span>
          </Link>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
