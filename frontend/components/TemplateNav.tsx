"use client";

import { ArrowLeft, ChevronDown } from "lucide-react";
import Link from "next/link";
import { Collapsible } from "radix-ui";
import { useState } from "react";
import { SidebarGroup, SidebarGroupContent, SidebarMenu, SidebarMenuItem } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { useBusinessCategories } from "@/hooks/use-super-admin";
import { TEMPLATE_GROUPS, type TemplateSection, templateBase } from "@/lib/template-sections";
import { cn } from "@/lib/utils";

function NavGroup({ label, items, base, pathname }: { label: string; items: TemplateSection[]; base: string; pathname: string }) {
  const [open, setOpen] = useState(true);
  return (
    <Collapsible.Root open={open} onOpenChange={setOpen}>
      <SidebarGroup className="py-1">
        <Collapsible.Trigger className="flex w-full cursor-pointer items-center justify-between rounded-md px-2 py-2 text-xs font-bold tracking-wider text-[#1f1f1f] uppercase hover:bg-[#e9e8ec]">
          {label}
          <ChevronDown className={cn("size-4 text-[#6b6b6b] transition-transform", !open && "-rotate-90")} />
        </Collapsible.Trigger>
        <Collapsible.Content>
          <SidebarGroupContent className="pt-1">
            <SidebarMenu className="gap-1">
              {items.map((item) => {
                const url = `${base}/${item.value}`;
                // Halaman turunan (edit role/form template) tetap menandai bagiannya.
                const active = pathname === url || pathname.startsWith(`${url}/`);
                return (
                  <SidebarMenuItem key={item.value}>
                    <Link
                      href={url}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:bg-[#e9e8ec]",
                        active ? "bg-[#E8F3FB] text-[#1980C0] hover:bg-[#E8F3FB]" : "text-[#4f4f4f]",
                      )}
                    >
                      <item.icon className="size-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </Collapsible.Content>
      </SidebarGroup>
    </Collapsible.Root>
  );
}

/** Navigasi sidebar di dalam template satu kategori bisnis: kembali ke daftar, nama kategori, dan bagian konfigurasi. */
export function TemplateNav({ categoryId, pathname }: { categoryId: string; pathname: string }) {
  const categories = useBusinessCategories();
  const category = categories.data?.find((item) => item.id === categoryId);
  const base = templateBase(categoryId);

  return (
    <>
      <SidebarGroup>
        <div className="space-y-3 rounded-xl border border-[#E4E4E7] bg-white p-3">
          <Link
            href="/admin/business-categories"
            className="flex items-center gap-2 rounded-lg bg-[#1980C0] px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[#166ea6]"
          >
            <ArrowLeft className="size-4" />
            Kembali ke Kategori Bisnis
          </Link>
          <div className="min-w-0 px-1">
            {categories.isLoading ? (
              <>
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="mt-1.5 h-3 w-1/2" />
              </>
            ) : category ? (
              <>
                <p className="text-sm font-semibold break-words text-[#1f1f1f]">{category.name}</p>
                <p className="text-xs text-[#6b6b6b]">Template konfigurasi</p>
              </>
            ) : (
              <p className="text-sm text-[#6b6b6b]">Kategori tidak dapat dimuat.</p>
            )}
          </div>
        </div>
      </SidebarGroup>
      {TEMPLATE_GROUPS.map((group) => (
        <NavGroup key={group.label} label={group.label} items={group.items} base={base} pathname={pathname} />
      ))}
    </>
  );
}
