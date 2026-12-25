import { Outlet } from "@tanstack/react-router";
import { useEffect } from "react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { startUpdateChecks } from "@/features/updates/updater";
import { AppSidebar } from "./app-sidebar";
import { TitleBar } from "./title-bar";

export function AppShell() {
  useEffect(startUpdateChecks, []);

  return (
    <SidebarProvider className="flex h-full min-h-0 flex-col">
      <TitleBar onSearch={() => {}} />
      <div className="flex min-h-0 flex-1">
        <AppSidebar />
        <main className="relative flex min-w-0 flex-1 flex-col">
          <div className="min-h-0 flex-1">
            <Outlet />
          </div>
        </main>
      </div>
    </SidebarProvider>
  );
}
