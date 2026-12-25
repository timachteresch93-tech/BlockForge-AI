import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { SettingsPage } from "@/features/settings/settings-page";
import { SETTINGS_TAB_IDS } from "@/features/settings/tabs";

export const Route = createFileRoute("/settings")({
  validateSearch: z.object({ tab: z.enum(SETTINGS_TAB_IDS).catch("allgemein").optional() }),
  component: SettingsPage,
});
