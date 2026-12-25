import { createFileRoute } from "@tanstack/react-router";
import { ServerPage } from "@/features/server/server-page";

export const Route = createFileRoute("/server")({ component: ServerPage });
