"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { EmbeddedPageProvider } from "@/components/embedded-page";
import { TemplateScope } from "@/components/auth/template-scope";
import { PageHeader } from "@/components/PageHeader";
import { getBreadcrumbTrail } from "@/components/PageHeading";
import { AppSidebar } from "@/components/Sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { type BusinessCategory, useBusinessCategories } from "@/hooks/use-super-admin";

const CRM_CONFIG = "/crm-configuration";

/** Link /crm-configuration/... di halaman konfigurasi yang ditanam diarahkan ke halaman template. */
export function templateHref(categoryId: string, path: string) {
  const base = `/admin/business-categories/${categoryId}`;
  if (!path.startsWith(`${CRM_CONFIG}/`)) return path;
  const [tab, ...rest] = path.slice(CRM_CONFIG.length + 1).split("/");
  return [base, tab, ...rest].join("/");
}

/** Halaman konfigurasi biasa yang dijalankan di dalam template kategori bisnis. */
export function TemplateConfig({ categoryId, title, hidden, children }: { categoryId: string; title: string; hidden?: string[]; children: ReactNode }) {
  return <EmbeddedPageProvider value={{ title, hidden, href: (path) => templateHref(categoryId, path) }}>{children}</EmbeddedPageProvider>;
}

/**
 * Kerangka halaman Atur Template: sidebar menu template (lihat TemplateNav), navbar, lalu isi yang berjalan
 * di company template (TemplateScope). Isi diberi padding sendiri karena halaman yang ditanam sudah ber-padding.
 */
export function TemplateFrame({
  categoryId,
  section,
  children,
}: {
  categoryId: string;
  /** Nama bagian untuk breadcrumb. */
  section?: string;
  children: (category: BusinessCategory) => ReactNode;
}) {
  const trail = getBreadcrumbTrail(usePathname());
  const categories = useBusinessCategories();
  const category = categories.data?.find((item) => item.id === categoryId);

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <PageHeader title={section ?? "Atur Template"} breadcrumbs={[...trail, ...(category ? [category.name] : []), ...(section ? [section] : [])]} />
        <div className="flex flex-1 flex-col overflow-y-auto">
          {categories.isLoading ? (
            <Skeleton className="m-4 h-60 rounded-xl" />
          ) : categories.isError ? (
            <div className="m-4 rounded-xl border border-dashed border-[#D64545]/40 py-12 text-center text-sm text-[#D64545]">
              Gagal memuat kategori bisnis.{" "}
              <button type="button" className="cursor-pointer font-medium underline" onClick={() => categories.refetch()}>
                Coba lagi
              </button>
            </div>
          ) : !category ? (
            <div className="m-4 rounded-xl border border-dashed border-[#E4E4E7] py-12 text-center text-sm text-muted-foreground">
              Kategori bisnis tidak ditemukan.{" "}
              <Link href="/admin/business-categories" className="font-medium text-[#1980C0] hover:underline">
                Kembali ke daftar kategori
              </Link>
            </div>
          ) : (
            <TemplateScope key={category.templateCompanyId} templateId={category.templateCompanyId}>
              {children(category)}
            </TemplateScope>
          )}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
