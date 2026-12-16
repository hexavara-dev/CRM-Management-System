"use client";

import * as React from "react";
import { PageHeader } from "@/components/PageHeader";
import { AppSidebar } from "@/components/Sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

/**
 * Halaman yang ditanam di halaman lain (Atur Template kategori bisnis): tanpa sidebar/navbar,
 * judul dari `title`, link antarhalaman diarahkan lewat `href`, dan `hidden` menyembunyikan bagian tertentu.
 */
export type EmbeddedPage = { title: string; href: (path: string) => string; hidden?: string[] };
const EmbeddedPageContext = React.createContext<EmbeddedPage | null>(null);

export function EmbeddedPageProvider({ value, children }: { value: EmbeddedPage; children: React.ReactNode }) {
  return <EmbeddedPageContext.Provider value={value}>{children}</EmbeddedPageContext.Provider>;
}

export function useEmbeddedPage() {
  return React.useContext(EmbeddedPageContext);
}

/** Link ke halaman lain; saat ditanam, diarahkan ke halaman penanamnya. */
export function useEmbeddedHref() {
  const embedded = useEmbeddedPage();
  return React.useCallback((path: string) => (embedded ? embedded.href(path) : path), [embedded]);
}

/**
 * Kerangka halaman: sidebar + navbar (`header`), atau isinya saja bila ditanam.
 * `actions` (tombol di navbar) tetap tampil di atas isi saat ditanam.
 */
export function PageShell({
  fill = false,
  header,
  title,
  breadcrumbs,
  actions,
  children,
}: {
  fill?: boolean;
  /** Navbar khusus; default PageHeader dari title/breadcrumbs/actions. */
  header?: React.ReactNode;
  title?: string;
  breadcrumbs?: string[];
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const embedded = useEmbeddedPage();
  if (embedded) {
    return (
      <>
        {actions && <div className="flex justify-end gap-2">{actions}</div>}
        {children}
      </>
    );
  }
  return (
    <SidebarProvider className={cn("overflow-hidden", fill && "lg:h-svh")}>
      <AppSidebar />
      <SidebarInset className={cn("w-0", fill && "lg:min-h-0")}>
        {header ?? <PageHeader title={title ?? ""} breadcrumbs={breadcrumbs} actions={actions} />}
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
}
