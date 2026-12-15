"use client";

import { AppSidebar } from "@/components/Sidebar";
import { useAuth } from "@/components/auth/auth-provider";
import { hasPermission } from "@/lib/permissions";
import { RoleManager } from "@/components/permissions/role-manager";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";

export default function RoleManagementPage() {
  const { user } = useAuth();
  if (user?.role !== "owner" || !hasPermission(user, "roles.view")) return null;

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <header className="flex h-16 shrink-0 items-center gap-2 border-b px-4">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-2 h-8 self-center!" />
          <div>
            <h1 className="text-lg font-semibold">Role Management</h1>
            <p className="text-xs text-muted-foreground">Kelola role dan permission dalam company.</p>
          </div>
        </header>
        <main className="flex flex-1 flex-col overflow-y-auto p-4 sm:p-6">
          <RoleManager roleHref="/settings/roles" />
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
