"use client";

import { Building2, ShieldCheck } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/PageHeader";
import { getBreadcrumbTrail } from "@/components/PageHeading";
import { PageIntro } from "@/components/PageIntro";
import { AppSidebar } from "@/components/Sidebar";
import { AccessManager } from "@/components/permissions/access-manager";
import { RoleManager } from "@/components/permissions/role-manager";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAdminCompanies } from "@/hooks/use-super-admin";

/** Super Admin mengatur role & akses user company mana pun tanpa membuka company tersebut. */
export default function AdminPermissionsPage() {
  return (
    <Suspense>
      <AdminPermissionsContent />
    </Suspense>
  );
}

function AdminPermissionsContent() {
  const pathname = usePathname();
  const trail = getBreadcrumbTrail(pathname);
  const router = useRouter();
  const companies = useAdminCompanies();
  // Company disimpan di URL agar tetap terpilih setelah kembali dari halaman edit role.
  const companyId = useSearchParams().get("company") ?? undefined;
  const setCompanyId = (id?: string) => router.replace(id ? `${pathname}?company=${id}` : pathname);
  const company = companies.data?.find((item) => item.id === companyId);

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <PageHeader title={trail.at(-1) ?? "Role & Permission"} breadcrumbs={trail} />
        <div className="space-y-4 overflow-y-auto p-4">
          <PageIntro
            icon={ShieldCheck}
            title="Role & Permission"
            description="Pilih company, lalu atur permission tiap role dan akses khusus tiap user. Menu hanya tampil bila permission Lihat-nya dicentang."
          />

          <section className="rounded-xl border border-[#E4E4E7] bg-white p-4 sm:p-5">
            <label htmlFor="permission-company" className="mb-1.5 block text-sm font-medium text-ink">Company</label>
            <SearchableSelect
              id="permission-company"
              icon={Building2}
              value={companyId}
              onChange={setCompanyId}
              placeholder={companies.isLoading ? "Memuat company..." : "Pilih company"}
              options={(companies.data ?? []).map((item) => ({ value: item.id, label: item.isActive ? item.name : `${item.name} (nonaktif)` }))}
              loading={companies.isLoading}
              searchPlaceholder="Cari company..."
              clearable={false}
              className="w-full sm:w-96"
              triggerClassName="h-10 text-sm"
            />
            {companies.isError && <p className="mt-2 text-sm text-[#D64545]">Gagal memuat daftar company.</p>}
            {!companies.isLoading && companies.data?.length === 0 && <p className="mt-2 text-sm text-muted-foreground">Belum ada company.</p>}
          </section>

          {companyId && company ? (
            <Tabs defaultValue="roles" className="space-y-4">
              <TabsList>
                <TabsTrigger value="roles">Role</TabsTrigger>
                <TabsTrigger value="users">Akses User</TabsTrigger>
              </TabsList>
              <TabsContent value="roles">
                <RoleManager key={companyId} companyId={companyId} roleHref={`/admin/permissions/${companyId}/roles`} />
              </TabsContent>
              <TabsContent value="users">
                <AccessManager key={companyId} companyId={companyId} />
              </TabsContent>
            </Tabs>
          ) : (
            <div className="rounded-xl border border-dashed border-[#E4E4E7] py-16 text-center text-sm text-muted-foreground">
              Pilih company untuk mulai mengatur role dan permission.
            </div>
          )}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
