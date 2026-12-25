import "./index.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { TooltipProvider } from "@/components/ui/tooltip";
import { initStores, startPage } from "@/stores/init";
import { router } from "./router";

const root = document.getElementById("root");
if (!root) throw new Error("#root fehlt");

await initStores();
if (startPage() === "workspace" && router.history.location.pathname === "/")
  await router.navigate({ to: "/workspace", replace: true });

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={new QueryClient()}>
      <TooltipProvider delayDuration={300}>
        <RouterProvider router={router} />
      </TooltipProvider>
    </QueryClientProvider>
  </StrictMode>,
);
