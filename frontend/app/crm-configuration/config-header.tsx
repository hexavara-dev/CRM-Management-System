"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { getBreadcrumbTrail } from "@/components/PageHeading";
import { PageHeader } from "@/components/PageHeader";
import { PageIntro } from "@/components/PageIntro";
import { PageShell, useEmbeddedHref, useEmbeddedPage } from "@/components/embedded-page";

/** Link ke halaman CRM Configuration; saat ditanam (Atur Template), diarahkan ke halaman penanamnya. */
export const useConfigHref = useEmbeddedHref;

/** Kerangka halaman CRM Configuration: sidebar + navbar, atau isinya saja bila ditanam. */
export function ConfigShell({ fill = false, children }: { fill?: boolean; children: React.ReactNode }) {
  return (
    <PageShell fill={fill} header={<ConfigNavbar />}>
      {children}
    </PageShell>
  );
}

/** Judul halaman CRM Configuration: breadcrumb, kotak ikon, judul, dan deskripsi. */
export function ConfigHeader({
  icon: Icon,
  description,
  actions,
}: {
  icon: LucideIcon;
  description: string;
  /** Tombol di kanan judul, mis. Preview dan Simpan. */
  actions?: React.ReactNode;
}) {
  const trail = getBreadcrumbTrail(usePathname());
  const embedded = useEmbeddedPage();
  return (
    <div className="space-y-4">
      <PageIntro icon={Icon} title={embedded?.title ?? trail[trail.length - 1] ?? ""} description={description} actions={actions} />
    </div>
  );
}

/** Navbar breadcrumb untuk halaman CRM Configuration agar sejajar dengan navbar global. */
export function ConfigNavbar() {
  const trail = getBreadcrumbTrail(usePathname());
  return <PageHeader title={trail[trail.length - 1] ?? ""} breadcrumbs={trail} />;
}
