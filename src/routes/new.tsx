import { createFileRoute } from "@tanstack/react-router";
import { NewProjectPage } from "@/features/new-project/new-project-page";

export const Route = createFileRoute("/new")({ component: NewProjectPage });
