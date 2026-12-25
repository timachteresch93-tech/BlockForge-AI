import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { UpdateCard } from "@/features/updates/update-card";
import { FOOTER_NAV, MAIN_NAV, type NavItem, PROJECT_NAV } from "./navigation";

export function AppSidebar({ status }: { status?: ReactNode }) {
  return (
    <Sidebar collapsible="icon" className="top-11 h-[calc(100svh-2.75rem)]">
      <SidebarContent>
        <NavGroup items={MAIN_NAV} />
        <NavGroup label="Projekt" items={PROJECT_NAV} />
      </SidebarContent>
      <SidebarFooter>
        <UpdateCard />
        <NavMenu items={FOOTER_NAV} />
        {status}
      </SidebarFooter>
    </Sidebar>
  );
}

function NavGroup({ label, items }: { label?: string; items: NavItem[] }) {
  return (
    <SidebarGroup>
      {label && <SidebarGroupLabel>{label}</SidebarGroupLabel>}
      <SidebarGroupContent>
        <NavMenu items={items} />
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

function NavMenu({ items }: { items: NavItem[] }) {
  return (
    <SidebarMenu>
      {items.map(({ to, label, icon: Icon }) => (
        <SidebarMenuItem key={to}>
          <SidebarMenuButton
            asChild
            tooltip={label}
            className="data-[status=active]:bg-sidebar-accent data-[status=active]:font-medium [&[data-status=active]_svg]:text-primary"
          >
            <Link to={to} activeOptions={{ exact: to === "/" }}>
              <Icon />
              <span>{label}</span>
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );
}
