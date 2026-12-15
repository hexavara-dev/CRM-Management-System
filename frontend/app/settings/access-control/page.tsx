"use client";

import { AppSidebar } from "@/components/Sidebar";
import { useAuth } from "@/components/auth/auth-provider";
import { hasPermission } from "@/lib/permissions";
import { AccessManager } from "@/components/permissions/access-manager";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";

export default function AccessControlPage() {
  const { user } = useAuth();
  const allowed = user?.role === "owner" && hasPermission(user, "access-control.view");

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <header className="flex h-16 shrink-0 items-center gap-2 border-b px-4">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-2 h-8 self-center!" />
          <div>
            <h1 className="text-lg font-semibold">Access Control</h1>
            <p className="text-xs text-muted-foreground">Atur permission khusus untuk setiap karyawan.</p>
          </div>
        </header>
        <main className="flex flex-1 flex-col overflow-y-auto p-4 sm:p-6">
          {allowed ? (
            <AccessManager />
          ) : (
            <div className="rounded-xl border border-dashed border-[#E4E4E7] p-10 text-center text-sm text-muted-foreground">
              Halaman ini hanya dapat diakses oleh Admin Perusahaan.
            </div>
          )}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
