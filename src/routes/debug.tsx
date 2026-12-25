import { createFileRoute } from "@tanstack/react-router";
import { DebugPage } from "@/features/debug/debug-page";

export const Route = createFileRoute("/debug")({ component: DebugPage });
