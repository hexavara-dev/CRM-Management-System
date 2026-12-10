"use client";

import {
  ArrowLeft,
  BanknoteArrowUp,
  ChartColumn,
  ChartLine,
  ChevronDown,
  CircleDollarSign,
  ClipboardList,
  GitFork,
  Info,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { Collapsible } from "radix-ui";
import { useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { useCostProject } from "@/hooks/use-cost-projects";
import { hasPermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";

/** `/cost/projects/:id` dan halaman turunannya → id proyek; selain itu null. */
export function costProjectIdFromPath(pathname: string) {
  return pathname.match(/^\/cost\/projects\/([^/]+)(?:\/|$)/)?.[1] ?? null;
}

type NavItem = {
  title: string;
  subtitle: string;
  path: string;
  icon: LucideIcon;
  permission: string;
};
type NavGroup = { label: string; items: NavItem[] };

const GROUPS: NavGroup[] = [
  {
    label: "Project",
    items: [
      {
        title: "Project Overview",
        subtitle: "Informasi proyek",
        path: "",
        icon: Info,
        permission: "cost.projects.view",
      },
      {
        title: "Project Cost In",
        subtitle: "Pemasukan proyek",
        path: "/cost-in",
        icon: BanknoteArrowUp,
        permission: "cost.in.view",
      },
    ],
  },
  {
    label: "Planning",
    items: [
      {
        title: "WBS",
        subtitle: "Work Breakdown Structure",
        path: "/wbs",
        icon: GitFork,
        permission: "cost.planning.view",
      },
      {
        title: "Termin Planning",
        subtitle: "Progres per termin",
        path: "/termin",
        icon: ClipboardList,
        permission: "cost.planning.view",
      },
    ],
  },
  {
    label: "Monitoring",
    items: [
      {
        title: "Cost Control",
        subtitle: "Riwayat & catat biaya",
        path: "/cost-out",
        icon: CircleDollarSign,
        permission: "cost.out.view",
      },
      {
        title: "Cost Report",
        subtitle: "RAB vs aktual",
        path: "/report",
        icon: ChartColumn,
        permission: "cost.report.view",
      },
      {
        title: "Progress Monitoring",
        subtitle: "Pantau & catat progres",
        path: "/progress",
        icon: ChartLine,
        permission: "cost.progress.view",
      },
    ],
  },
];

function NavGroupSection({
  group,
  base,
  pathname,
}: {
  group: NavGroup;
  base: string;
  pathname: string;
}) {
  const [open, setOpen] = useState(true);
  return (
    <Collapsible.Root open={open} onOpenChange={setOpen}>
      <SidebarGroup className="py-1">
        <Collapsible.Trigger className="flex w-full cursor-pointer items-center justify-between rounded-md px-2 py-2 text-xs font-bold tracking-wider text-[#1f1f1f] uppercase hover:bg-[#e9e8ec]">
          {group.label}
          <ChevronDown
            className={cn(
              "size-4 text-[#6b6b6b] transition-transform",
              !open && "-rotate-90",
            )}
          />
        </Collapsible.Trigger>
        <Collapsible.Content>
          <SidebarGroupContent className="pt-1">
            <SidebarMenu className="gap-1">
              {group.items.map((item) => {
                const url = `${base}${item.path}`;
                const active = item.path
                  ? pathname === url || pathname.startsWith(`${url}/`)
                  : pathname === url;
                return (
                  <SidebarMenuItem key={item.title}>
                    <Link
                      href={url}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-[#e9e8ec]",
                        active && "bg-[#E8F3FB] hover:bg-[#E8F3FB]",
                      )}
                    >
                      <item.icon
                        className={cn(
                          "size-5 shrink-0",
                          active ? "text-[#1980C0]" : "text-[#4f4f4f]",
                        )}
                      />
                      <span className="min-w-0 leading-tight">
                        <span
                          className={cn(
                            "block truncate text-sm font-semibold",
                            active ? "text-[#1980C0]" : "text-[#1f1f1f]",
                          )}
                        >
                          {item.title}
                        </span>
                        <span className="block truncate text-xs text-[#6b6b6b]">
                          {item.subtitle}
                        </span>
                      </span>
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

/** Navigasi sidebar di dalam satu proyek konstruksi: kembali ke daftar, info proyek, dan menu per kelompok sesuai permission. */
export function CostProjectNav({
  projectId,
  pathname,
}: {
  projectId: string;
  pathname: string;
}) {
  const { user } = useAuth();
  const { data, isLoading, isError } = useCostProject(projectId);
  const base = `/cost/projects/${projectId}`;
  const groups = GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => hasPermission(user, item.permission)),
  })).filter((group) => group.items.length > 0);

  return (
    <>
      <SidebarGroup>
        <div className="space-y-3 rounded-xl border border-[#E4E4E7] bg-white p-3">
          <Link
            href="/cost/projects"
            className="flex items-center gap-2 rounded-lg bg-[#1980C0] px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[#166ea6]"
          >
            <ArrowLeft className="size-4" />
            Kembali ke Daftar Proyek
          </Link>
          <div className="min-w-0 px-1">
            {isLoading ? (
              <>
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="mt-1.5 h-3 w-1/2" />
              </>
            ) : isError || !data ? (
              <p className="text-sm text-[#6b6b6b]">
                Proyek tidak dapat dimuat.
              </p>
            ) : (
              <>
                <p className="text-sm font-semibold break-words text-[#1f1f1f]">
                  {data.name}
                </p>
                <p className="truncate text-xs text-[#6b6b6b]">
                  {data.location || "Lokasi belum diisi"}
                </p>
              </>
            )}
          </div>
        </div>
      </SidebarGroup>
      {groups.map((group) => (
        <NavGroupSection
          key={group.label}
          group={group}
          base={base}
          pathname={pathname}
        />
      ))}
    </>
  );
}
