"use client";

import * as React from "react";
import { AuthUser } from "@/lib/types";
import { NavUser } from "@/components/nav-user";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";

type View = "home" | "watch" | "admin" | "console" | "resource";

interface AppSidebarProps extends React.ComponentProps<typeof Sidebar> {
  me: AuthUser | null;
  view: View;
  onChangeView: (view: View) => void;
  onLogout: () => void;
  servers: { serverId: string; projectName: string; playerCount: number }[];
  selectedServerId: string;
  onSelectServer: (serverId: string) => void;
}

export function AppSidebar({
  me,
  view,
  onChangeView,
  onLogout,
  servers,
  selectedServerId,
  onSelectServer,
  ...props
}: AppSidebarProps) {
  const items: { id: View; label: string }[] = [
    { id: "home", label: "Home" },
    { id: "watch", label: "Watch" },
    { id: "admin", label: "Admin" },
    { id: "console", label: "Console" },
    { id: "resource", label: "Resource" },
  ];

  return (
    <Sidebar collapsible="icon" variant="inset" {...props}>
      <SidebarHeader>
        <div className="px-2 py-1.5 text-sm font-semibold">GameViewCFX</div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Views</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {items.map((item) => (
                <SidebarMenuItem key={item.id}>
                  <SidebarMenuButton
                    isActive={view === item.id}
                    onClick={() => onChangeView(item.id)}
                  >
                    <span>{item.label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {view === "watch" && (
          <SidebarGroup>
            <SidebarGroupLabel>Servers</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={selectedServerId === "all"}
                    onClick={() => onSelectServer("all")}
                  >
                    <span>All servers ({servers.reduce((a, b) => a + b.playerCount, 0)})</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                {servers.map((s) => (
                  <SidebarMenuItem key={s.serverId}>
                    <SidebarMenuButton
                      isActive={selectedServerId === s.serverId}
                      onClick={() => onSelectServer(s.serverId)}
                    >
                      <span>{s.projectName || s.serverId}</span>
                      <span className="ml-auto text-xs text-muted-foreground">{s.playerCount}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>
      <SidebarFooter>
        <NavUser
          user={{
            name: me?.username || "Guest",
            email: me ? `${me.role}@gameviewcfx.local` : "guest@gameviewcfx.local",
            avatar: "/avatars/shadcn.jpg",
          }}
          onLogout={onLogout}
        />
        <div className="px-2 text-xs text-muted-foreground">{me ? `${me.username} (${me.role})` : "..."}</div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
