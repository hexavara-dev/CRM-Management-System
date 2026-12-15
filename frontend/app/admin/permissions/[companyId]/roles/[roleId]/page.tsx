"use client";

import { useParams, usePathname } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { getBreadcrumbTrail } from "@/components/PageHeading";
import { AppSidebar } from "@/components/Sidebar";
import { RoleForm } from "@/components/permissions/role-form";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { useAdminCompanies } from "@/hooks/use-super-admin";

/** Super Admin menambah/mengubah role sebuah company. */
export default function AdminRoleFormPage() {
  const trail = getBreadcrumbTrail(usePathname());
  const { companyId, roleId } = useParams<{ companyId: string; roleId: string }>();
  const company = useAdminCompanies().data?.find((item) => item.id === companyId);

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <PageHeader title={trail.at(-1) ?? "Role & Permission"} breadcrumbs={company ? [...trail, company.name] : trail} />
        <div className="flex flex-1 flex-col overflow-y-auto p-4 pb-0">
          <RoleForm roleId={roleId} companyId={companyId} backHref={`/admin/permissions?company=${companyId}`} />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
