import type { LinkProps } from "@tanstack/react-router";
import {
  BookOpen,
  Bug,
  CirclePlus,
  History,
  House,
  type LucideIcon,
  PanelsTopLeft,
  Server,
  Settings,
  Sparkles,
} from "lucide-react";

export type NavItem = { to: LinkProps["to"]; label: string; icon: LucideIcon };

export const MAIN_NAV: NavItem[] = [
  { to: "/", label: "Startseite", icon: House },
  { to: "/new", label: "Neues Projekt", icon: CirclePlus },
];

/** Seiten, die sich auf das geöffnete Projekt beziehen */
export const PROJECT_NAV: NavItem[] = [
  { to: "/workspace", label: "Arbeitsbereich", icon: PanelsTopLeft },
  { to: "/server", label: "Testserver", icon: Server },
  { to: "/debug", label: "Fehlerbehebung", icon: Bug },
  { to: "/history", label: "Verlauf", icon: History },
];

export const FOOTER_NAV: NavItem[] = [
  { to: "/setup", label: "KI einrichten", icon: Sparkles },
  { to: "/guide", label: "Anleitung", icon: BookOpen },
  { to: "/settings", label: "Einstellungen", icon: Settings },
];
