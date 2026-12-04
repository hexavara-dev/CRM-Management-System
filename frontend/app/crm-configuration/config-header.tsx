"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { getBreadcrumbTrail } from "@/components/PageHeading";
import { PageHeader } from "@/components/PageHeader";
import { PageIntro } from "@/components/PageIntro";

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
  return (
    <div className="space-y-4">
      <PageIntro icon={Icon} title={trail[trail.length - 1] ?? ""} description={description} actions={actions} />
    </div>
  );
}

/** Navbar breadcrumb untuk halaman CRM Configuration agar sejajar dengan navbar global. */
export function ConfigNavbar() {
  const trail = getBreadcrumbTrail(usePathname());
  return <PageHeader title={trail[trail.length - 1] ?? ""} breadcrumbs={trail} />;
}
