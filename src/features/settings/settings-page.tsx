import { getRouteApi, Link } from "@tanstack/react-router";
import {
  Code,
  FolderKanban,
  Info,
  Keyboard,
  type LucideIcon,
  Palette,
  Scale,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import type { ComponentType } from "react";
import { cn } from "@/lib/utils";
import { AiTab } from "./ai-tab";
import { AppearanceTab } from "./appearance-tab";
import { BuildTab } from "./build-tab";
import { EditorTab } from "./editor-tab";
import { GeneralTab } from "./general-tab";
import { InfoTab } from "./info-tab";
import { LegalTab } from "./legal-tab";
import { PrivacyTab } from "./privacy-tab";
import { ServerTab } from "./server-tab";
import { ShortcutsTab } from "./shortcuts-tab";
import { SETTINGS_TAB_IDS, SETTINGS_TABS, type SettingsTab } from "./tabs";

const CONTENT: Record<SettingsTab, { icon: LucideIcon; Tab: ComponentType }> = {
  allgemein: { icon: SlidersHorizontal, Tab: GeneralTab },
  darstellung: { icon: Palette, Tab: AppearanceTab },
  editor: { icon: Code, Tab: EditorTab },
  ki: { icon: Sparkles, Tab: AiTab },
  build: { icon: FolderKanban, Tab: BuildTab },
  server: { icon: Server, Tab: ServerTab },
  datenschutz: { icon: ShieldCheck, Tab: PrivacyTab },
  tasten: { icon: Keyboard, Tab: ShortcutsTab },
  recht: { icon: Scale, Tab: LegalTab },
  info: { icon: Info, Tab: InfoTab },
};

const route = getRouteApi("/settings");

function SettingsNav({ current }: { current: SettingsTab }) {
  return (
    <nav
      aria-label="Einstellungen"
      className="relative flex shrink-0 flex-wrap gap-1 border-b px-4 py-3 @3xl:w-56 @3xl:flex-col @3xl:flex-nowrap @3xl:overflow-y-auto @3xl:border-r @3xl:border-b-0 @3xl:py-6"
    >
      <h1 className="sr-only @3xl:not-sr-only @3xl:px-3 @3xl:pb-3 @3xl:font-semibold @3xl:text-lg @3xl:tracking-tight">
        Einstellungen
      </h1>
      {SETTINGS_TAB_IDS.map((tab) => {
        const { icon: Icon } = CONTENT[tab];
        const active = tab === current;
        return (
          <Link
            key={tab}
            to="/settings"
            search={{ tab }}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2 rounded-md px-3 py-2 text-muted-foreground text-sm outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
              active && "bg-accent font-medium text-foreground [&_svg]:text-primary",
            )}
          >
            <Icon className="size-4 shrink-0" />
            {SETTINGS_TABS[tab]}
          </Link>
        );
      })}
    </nav>
  );
}

export function SettingsPage() {
  const { tab = "allgemein" } = route.useSearch();
  const { Tab } = CONTENT[tab];
  return (
    <div className="@container h-full">
      <div className="flex h-full flex-col @3xl:flex-row">
        <SettingsNav current={tab} />
        <div key={tab} className="min-h-0 min-w-0 flex-1 overflow-y-auto">
          <div className="@container/settings mx-auto flex w-full max-w-3xl flex-col gap-6 px-8 py-6">
            <h2 className="font-semibold text-2xl tracking-tight">{SETTINGS_TABS[tab]}</h2>
            <Tab />
          </div>
        </div>
      </div>
    </div>
  );
}
