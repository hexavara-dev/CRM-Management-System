"use client";

import { Badge } from "@/components/ui/badge";
import { usePathname } from "next/navigation";
import { CostProjectNav, costProjectIdFromPath } from "@/components/CostProjectNav";
import { TemplateNav } from "@/components/TemplateNav";
import { templateCategoryIdFromPath } from "@/lib/template-sections";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  Archive,
  BookOpen,
  FileBarChart,
  TrendingUp,
  CalendarDays,
  Columns3,
  GitBranch,
  HardHat,
  Handshake,
  ListChecks,
  XCircle,
  Settings2,
  ShieldCheck,
  Layers,
  Sparkles,
  Tag,
  Users,
  Building,
  Building2,
  CalendarCheck2,
  Barcode,
  ChartColumn,
  ChevronDown,
  ChevronRight,
  Construction,
  Database,
  ClipboardList,
  CircleDollarSign,
  Landmark,
  ArrowLeftRight,
  Tags,
  CreditCard,
  DollarSign,
  FileClock,
  FileText,
  LogOut,
  MapPinned,
  Target,
  TextAlignStart,
  User2,
  UserCog,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import { Collapsible } from "radix-ui";
import * as React from "react";
import { useAuth } from "./auth/auth-provider";
import { isAdmin } from "@/lib/helper";
import { SUPER_ADMIN } from "@/lib/roles";

export type MenuItem = {
  title: string;
  url: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string | number;
  isActive?: boolean;
  visible?: boolean;
  /** Label kecil di atas submenu ini (mis. "Master Data" di dalam Finance); tampil saat berganti dari submenu sebelumnya. */
  section?: string;
  /** Submenu items. When set, the item toggles instead of navigating. */
  children?: Omit<MenuItem, "children">[];
};

export type MenuSection = {
  label?: string;
  items: MenuItem[];
  visible?: boolean;
};

export type SidebarUser = {
  name: string;
  email: string;
  avatar?: string;
};

export type AppSidebarProps = {
  /** Menu sections to display in the sidebar */
  // menuSections?: MenuSection[];
  /** Current user information */
  user?: SidebarUser;
  /** Logo component or text */
  logo?: React.ReactNode;
  /** Logo text to display */
  logoText?: string;
  /** Additional header content */
  headerContent?: React.ReactNode;
  /** Additional footer content */
  footerContent?: React.ReactNode;
  /** Sidebar variant */
  variant?: "sidebar" | "floating" | "inset";
  /** Sidebar side */
  side?: "left" | "right";
  /** Collapsible state */
  collapsible?: "offcanvas" | "icon" | "none";
};

const defaultUser: SidebarUser = {
  name: "John Doe",
  email: "john@hexavara.com",
};


const NAV_BUTTON_CLASS =
  "h-[31px] whitespace-nowrap rounded-md pl-5 pr-3 text-sm font-medium text-[#4f4f4f] hover:bg-[#e9e8ec] hover:text-[#4f4f4f] data-[active=true]:!bg-[#1980c0] data-[active=true]:!text-white data-[active=true]:[&>svg]:!text-white [&>svg]:size-4";

const NAV_SUB_BUTTON_CLASS =
  "h-[31px] whitespace-nowrap rounded-md pl-[44px] pr-3 text-sm font-medium text-[#4f4f4f] hover:bg-[#e9e8ec] hover:text-[#4f4f4f] data-[active=true]:!bg-[#1980c0] data-[active=true]:!text-white data-[active=true]:[&>svg]:!text-white [&>svg]:size-4";

function isPathActive(pathname: string, url: string) {
  return url === "/" ? pathname === "/" : pathname.startsWith(url);
}

/** Menu aktif kecuali ada menu sejajar yang URL-nya lebih spesifik dan juga cocok (mis. /cost vs /cost/master). */
function isMostSpecificActive(pathname: string, item: MenuItem, siblings: MenuItem[]) {
  if (!isPathActive(pathname, item.url)) return false;
  return !siblings.some(
    (other) => other !== item && other.visible && other.url.length > item.url.length && isPathActive(pathname, other.url),
  );
}

function isSubmenuPathActive(pathname: string, url: string) {
  return pathname === url;
}

function NavParentItem({
  item,
  pathname,
}: {
  item: MenuItem;
  pathname: string;
}) {
  const children = (item.children ?? []).filter((child) => child.visible !== false);
  const hasActiveChild = children.some((child) => isPathActive(pathname, child.url));
  const [open, setOpen] = React.useState(hasActiveChild);

  return (
    <Collapsible.Root open={open} onOpenChange={setOpen} asChild>
      <SidebarMenuItem>
        <Collapsible.Trigger asChild>
          {/* Judul menu panjang turun baris, tidak terpotong. */}
          <SidebarMenuButton className={`${NAV_BUTTON_CLASS} h-auto min-h-[31px] whitespace-normal py-1`}>
            <item.icon />
            <span>{item.title}</span>
            <ChevronRight
              className={`ml-auto shrink-0 transition-transform ${open ? "rotate-90" : ""}`}
            />
          </SidebarMenuButton>
        </Collapsible.Trigger>
        <Collapsible.Content>
          <SidebarMenuSub className="mx-0 mt-1 border-l-0 px-0 py-0">
            {children.map((child, index) => (
              <React.Fragment key={child.title}>
              {child.section && child.section !== children[index - 1]?.section && (
                <li className="px-2 pt-2 pb-1 text-xs text-ink-muted">{child.section}</li>
              )}
              <SidebarMenuSubItem>
                <SidebarMenuSubButton
                  asChild
                  className={NAV_SUB_BUTTON_CLASS}
                  isActive={isSubmenuPathActive(pathname, child.url)}
                >
                  <Link href={child.url}>
                    <child.icon />
                    <span>{child.title}</span>
                  </Link>
                </SidebarMenuSubButton>
              </SidebarMenuSubItem>
              </React.Fragment>
            ))}
          </SidebarMenuSub>
        </Collapsible.Content>
      </SidebarMenuItem>
    </Collapsible.Root>
  );
}

/** Super admin hanya mengelola company dan user, tanpa menu CRM. */
export const SUPER_ADMIN_MENU: MenuSection[] = [
  {
    // Grup pertama tanpa label, sama seperti sidebar user lain.
    visible: true,
    items: [
      { title: "Kelola Company", url: "/admin/companies", icon: Building2, visible: true },
      { title: "User Management", url: "/admin/users", icon: UserCog, visible: true },
      { title: "Role & Permission", url: "/admin/permissions", icon: ShieldCheck, visible: true },
      { title: "Kategori Bisnis", url: "/admin/business-categories", icon: Layers, visible: true },
    ],
  },
];

/** Single source of truth for the sidebar menu and the page breadcrumb. */
/** URL menu pertama yang terlihat; dipakai untuk mengarahkan user yang tidak punya akses Dashboard. */
export function firstMenuUrl(admin: boolean, permissions?: string[]): string | null {
  for (const section of buildMenuSections(admin, permissions)) {
    if (section.visible === false) continue;
    for (const item of section.items) {
      if (item.visible === false) continue;
      if (!item.children) return item.url;
      const child = item.children.find((c) => c.visible !== false);
      if (child) return child.url;
    }
  }
  return null;
}

export function buildMenuSections(admin: boolean, permissions?: string[]): MenuSection[] {
  const can = (permission: string) => permissions ? permissions.includes(permission) : admin;
  const hasCostAccess = permissions ? permissions.some((permission) => permission.startsWith("cost.")) : admin;
  // Setiap menu CRM punya permission "Lihat" sendiri; induk tampil bila salah satu submenu boleh dibuka.
  const canLeadsMenu = can("leads.view") || can("viewings.view") || can("leads.archive.view");
  const canDealsMenu = can("deals.view") || can("deals.lost.view");
  const crmConfig = (menu: string) => can(`crm-config.${menu}.view`);
  const canCrmConfig = ["labels", "form-templates", "lead-pipeline", "deal-pipeline", "lead-sources", "lead-activities", "archive-categories"].some(crmConfig);
  return [
    {
      visible: true,
      items: [
        {
          title: "Dashboard",
          url: "/",
          icon: ChartColumn,
          visible: can("dashboard.view"),
        },
        {
          title: "Product Management",
          url: "/projects",
          icon: CreditCard,
          visible: can("projects.view"),
          children: [
            { title: "Products", url: "/projects", icon: TextAlignStart },
            { title: "Types", url: "/types", icon: Barcode },
            {
              title: "Specifications & Media",
              url: "/specifications",
              icon: ClipboardList,
            },
            { title: "Siteplans", url: "/siteplans", icon: MapPinned },
            ...(admin
              ? [{ title: "Konfigurasi Fasilitas", url: "/product-configuration/facilities", icon: Sparkles }]
              : []),
          ],
        },
        {
          title: "Availability & Reservation",
          url: "/availability",
          icon: Building,
          visible: can("availability.view") || can("reservations.view"),
          children: [
            { title: "Project Availability", url: "/availability", icon: Building, visible: can("availability.view") },
            {
              title: "Reservations",
              url: "/reservation",
              icon: CalendarCheck2,
              visible: can("reservations.view"),
            },
          ],
        },
        {
          title: "Pricing Management",
          url: "/pricing",
          icon: FileClock,
          visible: can("pricing.view"),
          children: [
            { title: "Pricing", url: "/pricing", icon: DollarSign },
          ],
        },
      ],
    },
    {
      label: "CRM",
      // Disembunyikan bila tidak ada menu CRM yang boleh dibuka (mis. role Cost Management).
      visible: canLeadsMenu || canDealsMenu || canCrmConfig,
      items: [
        {
          title: "Leads Management",
          url: "/leads",
          icon: Users,
          visible: canLeadsMenu,
          children: [
            { title: "Daftar Leads", url: "/leads", icon: ListChecks, visible: can("leads.view") },
            { title: "Visit Schedule Leads", url: "/viewings", icon: CalendarCheck2, visible: can("viewings.view") },
            { title: "Arsip Leads", url: "/leads/archive", icon: Archive, visible: can("leads.archive.view") },
          ],
        },
        {
          title: "Deals Management",
          url: "/deals",
          icon: Handshake,
          visible: canDealsMenu,
          children: [
            { title: "Daftar Deals", url: "/deals", icon: ListChecks, visible: can("deals.view") },
            { title: "Lost Deals", url: "/deals/lost", icon: XCircle, visible: can("deals.lost.view") },
          ],
        },
        {
          title: "CRM Configuration",
          url: "/crm-configuration",
          icon: Settings2,
          visible: canCrmConfig,
          children: [
            { title: "Konfigurasi Leads Label", url: "/crm-configuration/leads-label", icon: Tag, visible: crmConfig("labels") },
            { title: "Konfigurasi Form Template", url: "/crm-configuration/form-template", icon: FileText, visible: crmConfig("form-templates") },
            { title: "Konfigurasi Leads Pipeline", url: "/crm-configuration/leads-pipeline", icon: Columns3, visible: crmConfig("lead-pipeline") },
            { title: "Konfigurasi Deals Pipeline", url: "/crm-configuration/deals-pipeline", icon: GitBranch, visible: crmConfig("deal-pipeline") },
            { title: "Konfigurasi Leads Source", url: "/crm-configuration/leads-source", icon: Target, visible: crmConfig("lead-sources") },
            { title: "Konfigurasi Leads Activity", url: "/crm-configuration/leads-activity", icon: CalendarDays, visible: crmConfig("lead-activities") },
            { title: "Konfigurasi Kategori Arsip", url: "/crm-configuration/leads-archive-category", icon: Archive, visible: crmConfig("archive-categories") },
          ],
        },
      ],
    },
    {
      // Penggabungan CBS: menu ditambahkan per tahap sesuai modul yang sudah selesai.
      label: "Cost Management",
      visible: hasCostAccess,
      items: [
        { title: "Dashboard", url: "/cost", icon: HardHat, visible: hasCostAccess },
        { title: "Project Tracking", url: "/cost/projects", icon: Construction, visible: can("cost.projects.view") },
        {
          // Laporan keuangan lain (Laba Sales, Piutang, Hutang) ditambahkan per tahap.
          title: "Finance",
          url: "/cost/finance",
          icon: CircleDollarSign,
          visible: can("cost.finance.view"),
          children: [
            { title: "Transaksi Kas & Bank", url: "/cost/finance/transactions", icon: ArrowLeftRight },
            { title: "Buku Besar", url: "/cost/finance/ledger", icon: BookOpen },
            { title: "Rekening Kas & Bank", url: "/cost/finance/accounts", icon: Landmark, section: "Master Data" },
            { title: "Kategori Pengeluaran", url: "/cost/finance/expense-categories", icon: Tags, section: "Master Data" },
            { title: "Laporan Laba Rugi", url: "/cost/finance/reports/profit-loss", icon: TrendingUp, section: "Laporan Keuangan" },
            { title: "Laporan Kas & Bank", url: "/cost/finance/reports/cash-bank", icon: FileBarChart, section: "Laporan Keuangan" },
          ],
        },
        { title: "Master Data", url: "/cost/master", icon: Database, visible: can("cost.master.view") },
      ],
    },
    {
      label: "Settings",
      visible: admin && (can("users.view") || can("roles.view") || can("access-control.view")),
      items: [
        { title: "Team", url: "/team", icon: UserPlus, visible: admin && can("users.view") },
        { title: "Role Management", url: "/settings/roles", icon: ShieldCheck, visible: admin && can("roles.view") },
        { title: "Access Control", url: "/settings/access-control", icon: ShieldCheck, visible: admin && can("access-control.view") },
      ],
    },
  ];
}

export function SidebarOpenTrigger() {
  const { state, isMobile } = useSidebar();
  if (!isMobile && state === "expanded") return null;
  return <SidebarTrigger className="-ml-1" />;
}

export function AppSidebar({
  // menuSections = defaultMenuSections,
  user,
  logo,
  logoText = "Hexavara",
  headerContent,
  footerContent,
  variant = "sidebar",
  side = "left",
  collapsible = "offcanvas",
}: AppSidebarProps) {
  const { user: authUser, logout, actingCompany, leaveCompany } = useAuth();
  const pathname = usePathname();
  const sidebarUser: SidebarUser = user || {
    name: authUser?.name || defaultUser.name,
    email: authUser?.email || defaultUser.email,
  };

  const admin = isAdmin();
  const costProjectId = costProjectIdFromPath(pathname);
  // Di halaman Atur Template, sidebar Super Admin berganti ke menu template kategori bisnis.
  const templateCategoryId = authUser?.role === SUPER_ADMIN ? templateCategoryIdFromPath(pathname) : null;
  const menuSections = authUser?.role === SUPER_ADMIN ? SUPER_ADMIN_MENU : buildMenuSections(admin, authUser?.permissions);

  const handleLogout = () => {
    logout();
  };

  return (
    <Sidebar variant={variant} side={side} collapsible={collapsible}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild className="min-w-0 flex-1">
              <Link href="/">
                <div className="flex items-center gap-2">
                  {logo || (
                    <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                      <Building2 className="size-4" />
                    </div>
                  )}
                  <div className="flex flex-col gap-0.5 leading-none">
                    <span className="font-semibold">{logoText}</span>
                    <span className="text-xs text-muted-foreground">CRM</span>
                  </div>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>

        {headerContent}
      </SidebarHeader>

      <SidebarContent>
        {templateCategoryId ? <TemplateNav categoryId={templateCategoryId} pathname={pathname} /> : costProjectId ? <CostProjectNav projectId={costProjectId} pathname={pathname} /> : menuSections.map(
          (section) =>
            section.visible && (
              <SidebarGroup key={section.label ?? "primary"}>
                {section.label && (
                  <SidebarGroupLabel>{section.label}</SidebarGroupLabel>
                )}
                <SidebarGroupContent>
                  <SidebarMenu className="gap-[11px]">
                    {section.items.map(
                      (item) =>
                        item.visible &&
                        (item.children ? (
                          <NavParentItem
                            key={item.title}
                            item={item}
                            pathname={pathname}
                          />
                        ) : (
                          <SidebarMenuItem key={item.title}>
                            <SidebarMenuButton
                              asChild
                              className={NAV_BUTTON_CLASS}
                              isActive={isMostSpecificActive(pathname, item, section.items)}
                            >
                              <Link href={item.url}>
                                <item.icon />
                                <span>{item.title}</span>
                                {item.badge !== undefined && (
                                  <Badge
                                    variant="destructive"
                                    className="ml-auto shrink-0"
                                  >
                                    {item.badge}
                                  </Badge>
                                )}
                              </Link>
                            </SidebarMenuButton>
                          </SidebarMenuItem>
                        )),
                    )}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            ),
        )}
      </SidebarContent>

      <SidebarFooter>
        {actingCompany && (
          // Super admin sedang membuka company lain: jalan pintas kembali ke Kelola Company.
          <div className="rounded-lg border border-[#B2DDFF] bg-[#EFF8FF] p-2.5">
            <p className="text-xs text-[#475467]">Sedang membuka</p>
            <p className="mb-2 break-words text-sm font-semibold text-[#1f1f1f]">{actingCompany.name || "Company"}</p>
            <button
              type="button"
              onClick={leaveCompany}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-[#1980C0] bg-white px-3 py-1.5 text-sm font-medium text-[#1980C0] hover:bg-[#E5F1FA]"
            >
              <LogOut className="size-4" />
              Keluar dari Company
            </button>
          </div>
        )}
        {footerContent || (
          <SidebarMenu>
            <SidebarMenuItem>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <SidebarMenuButton
                    size="lg"
                    className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                  >
                    <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                      <User2 className="size-4" />
                    </div>
                    <div className="flex flex-col gap-0.5 leading-none text-left">
                      <span className="font-semibold">{sidebarUser.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {sidebarUser.email}
                      </span>
                    </div>
                    <ChevronDown className="ml-auto" />
                  </SidebarMenuButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  side="top"
                  className="w-[--radix-popper-anchor-width]"
                >
                  <DropdownMenuItem asChild>
                    <Link href="/profile" className="cursor-pointer">
                      <User2 className="size-4" />
                      Profile
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="cursor-pointer text-red-600"
                    onClick={handleLogout}
                  >
                    <LogOut className="size-4" />
                    Log out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </SidebarMenuItem>
          </SidebarMenu>
        )}
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}
