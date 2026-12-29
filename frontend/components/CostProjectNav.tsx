"use client";

import {
  ArrowLeft,
  BanknoteArrowUp,
  CalendarRange,
  ChartColumn,
  ChartLine,
  ChartNoAxesCombined,
  CircleDollarSign,
  ClipboardList,
  FileClock,
  FileText,
  HandCoins,
  Info,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/components/auth/auth-provider";
import { SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarMenu, SidebarMenuItem } from "@/components/ui/sidebar";
import { useCostBudgetLabel } from "@/hooks/use-cost-projects";
import { hasPermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";

/** `/cost/projects/:id` dan halaman turunannya → id proyek; selain itu null. */
export function costProjectIdFromPath(pathname: string) {
  return pathname.match(/^\/cost\/projects\/([^/]+)(?:\/|$)/)?.[1] ?? null;
}

type NavItem = {
  title: string;
  icon: LucideIcon;
  /** Kosong = halaman belum tersedia; menu tampil nonaktif. */
  path?: string;
  permission?: string;
};
type NavGroup = { label: string; items: NavItem[] };

const GROUPS: NavGroup[] = [
  {
    label: "Project Management",
    items: [
      { title: "Project Overview", path: "", icon: Info, permission: "cost.projects.view" },
      { title: "WBS", path: "/wbs", icon: ChartNoAxesCombined, permission: "cost.planning.view" },
      { title: "Contract", icon: FileText },
      { title: "Schedule Timeline", path: "/schedule", icon: CalendarRange, permission: "cost.planning.view" },
    ],
  },
  {
    label: "Cost Management",
    items: [
      { title: "Project Cost In", path: "/cost-in", icon: BanknoteArrowUp, permission: "cost.in.view" },
      { title: "Project Cost Out", path: "/cost-out", icon: CircleDollarSign, permission: "cost.out.view" },
    ],
  },
  {
    label: "Finance",
    items: [
      { title: "Finance", icon: FileClock },
      // Sementara sampai digantikan Revenue & Claim.
      { title: "Termin Planning", path: "/termin", icon: ClipboardList, permission: "cost.planning.view" },
      { title: "Revenue & Claim", icon: HandCoins },
    ],
  },
  {
    label: "Report & Analysis",
    items: [
      { title: "Cost Report", path: "/report", icon: ChartColumn, permission: "cost.report.view" },
      { title: "Progress Monitoring", path: "/progress", icon: ChartLine, permission: "cost.progress.view" },
    ],
  },
];

function NavLink({ item, title = item.title, base, pathname }: { item: NavItem; title?: string; base: string; pathname: string }) {
  const content = (active: boolean) => (
    <>
      <item.icon className={cn("size-5 shrink-0", active ? "text-[#1980C0]" : "text-[#4f4f4f]")} />
      <span className={cn("min-w-0 flex-1 truncate text-sm font-semibold", active ? "text-[#1980C0]" : "text-[#1f1f1f]")}>{title}</span>
    </>
  );
  if (item.path === undefined) {
    return (
      <span aria-disabled="true" title="Segera hadir" className="flex cursor-not-allowed items-center gap-3 rounded-lg px-3 py-2.5 opacity-60">
        {content(false)}
      </span>
    );
  }
  const url = `${base}${item.path}`;
  const active = item.path ? pathname === url || pathname.startsWith(`${url}/`) : pathname === url;
  return (
    <Link
      href={url}
      aria-current={active ? "page" : undefined}
      className={cn("flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-[#e9e8ec]", active && "bg-[#E8F3FB] hover:bg-[#E8F3FB]")}
    >
      {content(active)}
    </Link>
  );
}

/** Navigasi sidebar di dalam satu proyek konstruksi: kembali ke daftar dan menu per kelompok sesuai permission. */
export function CostProjectNav({ projectId, pathname }: { projectId: string; pathname: string }) {
  const { user } = useAuth();
  const budgetLabel = useCostBudgetLabel(projectId);
  const base = `/cost/projects/${projectId}`;
  const groups = GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.permission || hasPermission(user, item.permission)),
  })).filter((group) => group.items.some((item) => item.path !== undefined));

  return (
    <>
      <SidebarGroup className="border-b border-[#E4E4E7] pb-4">
        <Link
          href="/cost/projects"
          className="flex items-center gap-2 rounded-lg border border-[#1980C0] px-3 py-2 text-sm font-medium text-[#1980C0] transition-colors hover:bg-[#E8F3FB]"
        >
          <ArrowLeft className="size-4" />
          Back
        </Link>
      </SidebarGroup>
      {groups.map((group) => (
        <SidebarGroup key={group.label} className="py-1">
          <SidebarGroupLabel className="text-xs font-medium tracking-wide text-[#8a8a8a] uppercase">{group.label}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-1">
              {group.items.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <NavLink item={item} title={item.path === "/wbs" ? `WBS & ${budgetLabel}` : undefined} base={base} pathname={pathname} />
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      ))}
    </>
  );
}
