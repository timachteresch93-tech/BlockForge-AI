import { Outlet, useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ErrorBoundary } from "react-error-boundary";
import { SidebarProvider } from "@/components/ui/sidebar";
import { Toaster } from "@/components/ui/sonner";
import { usePersistence } from "@/stores/persistence";
import { useSettings } from "@/stores/settings";
import { AiStatus } from "./ai-status";
import { AppSidebar } from "./app-sidebar";
import { BannerBar, SaveProblemBar } from "./banner-bar";
import { CommandPalette } from "./command-palette";
import { DialogHost } from "./dialog-host";
import { LoadError } from "./load-error";
import { PageError } from "./page-error";
import { TitleBar } from "./title-bar";
import { useAppHotkeys } from "./use-app-hotkeys";
import { useAppearance } from "./use-appearance";
import { useWebviewGuard } from "./use-webview-guard";

export function AppShell() {
  const router = useRouter();
  const [searching, setSearching] = useState(false);
  const { toastSec, theme } = useSettings();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const unreadable = usePersistence((s) => s.state === "load-error");
  useAppearance();
  useWebviewGuard();
  // Sonst bliebe die alte Seite beim ersten Öffnen kurz bedienbar
  useEffect(() => void router.preloadRoute({ to: "/workspace" }), [router]);
  useAppHotkeys(() => setSearching((open) => !open));

  return (
    <SidebarProvider className="flex h-full min-h-0 flex-col">
      <TitleBar onSearch={() => setSearching(true)} />
      <div className="flex min-h-0 flex-1">
        <AppSidebar status={<AiStatus />} />
        <main className="flex min-w-0 flex-1 flex-col">
          <SaveProblemBar />
          <BannerBar />
          <div className="min-h-0 flex-1">
            <ErrorBoundary FallbackComponent={PageError} resetKeys={[path]}>
              {unreadable ? <LoadError /> : <Outlet />}
            </ErrorBoundary>
          </div>
        </main>
      </div>
      <CommandPalette open={searching} onOpenChange={setSearching} />
      <DialogHost />
      <Toaster theme={theme} position="bottom-right" duration={toastSec * 1000} />
    </SidebarProvider>
  );
}
