"use client";

import { AddDealDialog } from "@/app/deals/components/add-deal-dialog";
import { DealsPipelineTab } from "@/app/deals/components/deals-pipeline-tab";
import { useAuth } from "@/components/auth/auth-provider";
import { hasPermission } from "@/lib/permissions";
import { AppSidebar } from "@/components/Sidebar";
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Card } from "@/components/ui/card";
import { KpiCard as Kpi } from "@/components/ui/kpi-card";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { type DealFilters, useDeals } from "@/hooks/use-deals";
import { useFinancingBanks } from "@/hooks/use-financing-banks";
import { usePipelineStages } from "@/hooks/use-pipeline-stages";
import { useAllProjects } from "@/hooks/use-projects";
import { useUsers } from "@/hooks/use-users";
import { formatRupiah } from "@/lib/helper";
import type { DealPaymentMethod } from "@/types/deal";
import {
  CalendarDays,
  CircleDollarSign,
  Columns3,
  FileText,
  List,
  MoreVertical,
  Plus,
  Search,
  Target,
  Trophy,
  X,
} from "lucide-react";
import { DataTable } from "@/components/ui/data-table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { WhatsAppLink } from "@/components/ui/whatsapp-link";
import type { Deal } from "@/types/deal";
import type { ColumnDef } from "@tanstack/react-table";
import { MobileRecordList, type MobileRecordItem } from "@/components/crm/mobile-record-list";
import { useLeadLabels } from "@/hooks/use-lead-labels";
import { MobileQuickActionSheet, type QuickActionValues } from "@/components/crm/mobile-quick-action-sheet";
import { useDealStageMove } from "@/app/deals/components/use-deal-stage-move";
import { useLeadActivityTypeCatalog } from "@/hooks/use-lead-activity-types";
import { activityTypeLabel } from "@/app/leads/[id]/components/tabs/activities-tab";
import { LabelBadge } from "@/app/crm-configuration/leads-label/label-icons";
import { RecordNotesTooltip } from "@/components/crm/record-notes-tooltip";
import type { QuickLastActivity } from "@/components/crm/mobile-quick-action-sheet";
import { useActivities } from "@/hooks/use-activities";
import { invalidateDealData } from "@/hooks/use-create-deal";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import type { DateRange } from "react-day-picker";


const paymentLabels: Record<DealPaymentMethod, string> = {
  CASH: "Tunai",
  KPR: "KPR",
  KPR_SHARIA: "KPR Syariah",
};

const daysSince = (value?: string) =>
  value
    ? Math.max(
        0,
        Math.floor((Date.now() - new Date(value).getTime()) / 86_400_000),
      )
    : null;

const dateValue = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const dateLabel = (date: Date) =>
  date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

/** Ringkasan KPI harus tetap terbaca tanpa meluber dari kartu. */
const formatCompactRupiah = (value: number) => {
  const amount = Number.isFinite(value) ? Math.max(0, value) : 0;
  const format = (number: number) =>
    new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(number);

  if (amount >= 1_000_000_000) return `Rp ${format(amount / 1_000_000_000)} M`;
  if (amount >= 1_000_000) return `Rp ${format(amount / 1_000_000)} Jt`;
  if (amount >= 1_000) return `Rp ${format(amount / 1_000)} Rb`;
  return formatRupiah(amount);
};


function FilterLabel({ children }: { children: string }) {
  return (
    <p className="mb-1 block text-xs font-medium text-foreground">{children}</p>
  );
}

export default function DealsPage() {
  const router = useRouter();
  const [tab, setTab] = useState("list");
  const [filters, setFilters] = useState<DealFilters>({ page: 1, limit: 10 });
  const [search, setSearch] = useState("");
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState("");
  const { deals, pagination, summary, isLoading, isError, deleteDeal, isDeleting, transitionDealStage, isTransitioning } =
    useDeals(filters);
  const { data: configuredStages = [] } = usePipelineStages("deal");
  const { data: projects, isLoading: projectsLoading } = useAllProjects();
  const { users } = useUsers();
  const { user } = useAuth();
  // Sama dengan backend: hapus permanen hanya untuk owner dengan deals.update.
  const canDeleteDeal = user?.role === "owner" && hasPermission(user, "deals.update");
  const { data: banks = [] } = useFinancingBanks(true);
  const stages = useMemo(
    () => configuredStages.filter((stage) => stage.isActive),
    [configuredStages],
  );
  const leadLabelsQuery = useLeadLabels(undefined, 1, 100);
  const leadLabels = (leadLabelsQuery.data?.data ?? []).filter((label) => label.isActive);
  const mobileDealItems: MobileRecordItem[] = deals.map((deal) => ({
    id: deal.id,
    href: `/deals/${deal.id}`,
    name: [deal.lead?.customer?.firstName, deal.lead?.customer?.lastName].filter(Boolean).join(" ") || "Tanpa nama",
    lines: [
      [deal.unit?.variant?.product?.name, deal.unit?.code].filter(Boolean).join(" - "),
      `${formatRupiah(deal.amount ?? deal.expectedAmount ?? 0)} · ${paymentLabels[deal.paymentMethod]}`,
    ],
    labels: deal.labels,
    badge: (
      <Badge colorHex={deal.stage?.color ?? "#64748B"} className="max-w-full truncate px-1.5 py-0.5 text-[10px]">
        {deal.stage?.name || "Belum ditentukan"}
      </Badge>
    ),
    time: deal.lastActivityAt,
  }));
  // Quick action mobile: catat aktivitas & ubah fase langsung dari daftar.
  const canUpdateDeal = hasPermission(user, "deals.update");
  const [quickDealId, setQuickDealId] = useState<string | null>(null);
  const [quickSaving, setQuickSaving] = useState(false);
  const quickDeal = deals.find((deal) => deal.id === quickDealId) ?? null;
  const quickItem = mobileDealItems.find((item) => item.id === quickDealId) ?? null;
  const activityTypes = useLeadActivityTypeCatalog();
  const dealLastActivity = useCallback(
    (deal?: Deal | null): QuickLastActivity | null => {
      const last = deal?.lastActivity;
      return last
        ? { label: activityTypeLabel(last.activityType, activityTypes.byId), at: last.activityDate ?? last.createdAt, actorName: last.actor?.name, note: last.notes?.[0]?.content }
        : null;
    },
    [activityTypes.byId],
  );
  const { createLeadActivity } = useActivities();
  const queryClient = useQueryClient();
  const dealStageMove = useDealStageMove({ stages, transitionDealStage, saving: isTransitioning });
  const saveQuickAction = async ({ stageId, typeId, description }: QuickActionValues) => {
    if (!quickDeal) return false;
    setQuickSaving(true);
    try {
      if (typeId && description) {
        await createLeadActivity({
          dealId: quickDeal.id,
          activityType: typeId,
          activityDate: new Date().toISOString(),
          notes: { create: { title: activityTypes.byId.get(typeId)?.name ?? typeId, content: description } },
        });
        await invalidateDealData(queryClient);
      }
      const target = stageId ? stages.find((stage) => stage.id === stageId) : undefined;
      setQuickDealId(null);
      if (target) void dealStageMove.requestMove(quickDeal, target);
      return true;
    } catch {
      // Toast ditangani mutation.
      return false;
    } finally {
      setQuickSaving(false);
    }
  };
  const updateFilters = (patch: Partial<DealFilters>) =>
    setFilters((current) => ({ ...current, ...patch, page: patch.page ?? 1 }));
  const dealPeriod: DateRange | undefined = filters.startDate
    ? {
        from: new Date(`${filters.startDate}T00:00:00`),
        to: filters.endDate
          ? new Date(`${filters.endDate}T00:00:00`)
          : undefined,
      }
    : undefined;
  const periodLabel = dealPeriod?.from
    ? dealPeriod.to
      ? `${dateLabel(dealPeriod.from)} – ${dateLabel(dealPeriod.to)}`
      : dateLabel(dealPeriod.from)
    : "Semua Periode";
  const columns = useMemo<ColumnDef<Deal>[]>(
    () => [
      {
        id: "customer",
        header: "Nama Customer",
        size: 160,
        cell: ({ row }) => {
          const customer = row.original.lead?.customer;
          const name = customer ? `${customer.firstName} ${customer.lastName ?? ""}`.trim() : "-";
          return (
            <div className="space-y-0.5">
              <Link
                href={`/deals/${row.original.id}`}
                className="block break-words font-semibold text-ink hover:text-primary"
              >
                {name}
              </Link>
              <WhatsAppLink phone={customer?.phoneNumber} />
            </div>
          );
        },
      },
      {
        id: "product",
        header: "Product",
        size: 190,
        cell: ({ row }) => {
          const product = row.original.unit?.variant.product.name;
          return product ? (
            <span title={product} className="block max-w-full truncate rounded-md bg-primary-surface px-2 py-1 text-[11px] font-medium text-primary">
              {product}
            </span>
          ) : (
            <span>-</span>
          );
        },
      },
      {
        id: "unit",
        header: "Unit",
        size: 120,
        cell: ({ row }) => (
          <span className="block break-words">{row.original.unit?.code ?? "-"}</span>
        ),
      },
      {
        id: "amount",
        header: "Harga Deals",
        size: 130,
        cell: ({ row }) => (
          <span className="whitespace-nowrap font-semibold text-ink">
            {formatRupiah(row.original.amount ?? row.original.expectedAmount ?? 0)}
          </span>
        ),
      },
      {
        id: "payment",
        header: "Pembayaran",
        size: 120,
        cell: ({ row }) => (
          <div className="space-y-1">
            <Badge variant="secondary" className="px-1.5 py-0.5 text-[10px]">
              {paymentLabels[row.original.paymentMethod]}
            </Badge>
            {row.original.paymentMethod !== "CASH" && row.original.bankName && (
              <p className="break-words text-[10px] text-muted-foreground">{row.original.bankName}</p>
            )}
          </div>
        ),
      },
      {
        id: "stage",
        header: "Fase Deal",
        size: 140,
        cell: ({ row }) => (
          <Badge
            colorHex={row.original.stage?.color ?? "#64748B"}
            className="max-w-full truncate px-1.5 py-0.5 text-[10px]"
            title={row.original.stage?.name}
          >
            {row.original.stage?.name || "Belum ditentukan"}
          </Badge>
        ),
      },
      {
        id: "prospect",
        header: "Prospek",
        size: 130,
        cell: ({ row }) => (
          <RecordNotesTooltip notes={row.original.notes} lastActivity={dealLastActivity(row.original)}>
            {row.original.labels?.length ? (
              <div className="flex flex-col items-start gap-1">
                {row.original.labels.map((label) => (
                  <LabelBadge
                    key={label.id}
                    name={label.name}
                    color={label.color}
                    icon={label.icon}
                    className="gap-1 px-1.5 py-0.5 text-[10px]"
                  />
                ))}
              </div>
            ) : (
              <span>-</span>
            )}
          </RecordNotesTooltip>
        ),
      },
      {
        id: "assignedSales",
        header: "Assigned Sales",
        size: 130,
        cell: ({ row }) => (
          <span className="block break-words">
            {row.original.assignedUser?.name || row.original.assignedUser?.email || "-"}
          </span>
        ),
      },
      {
        id: "lastUpdate",
        header: "Last Update",
        size: 90,
        cell: ({ row }) => {
          const days = daysSince(row.original.lastActivityAt);
          return (
            <span
              className="whitespace-nowrap font-semibold text-ink"
              title={row.original.lastActivityAt ? dateLabel(new Date(row.original.lastActivityAt)) : undefined}
            >
              {days === null ? "-" : `${days} hari`}
            </span>
          );
        },
      },
      {
        id: "actions",
        header: () => <div className="text-center">Action</div>,
        size: 64,
        cell: ({ row }) => {
          const deal = row.original;
          return (
            <div className="flex justify-center">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" className="size-8" aria-label="Aksi Deal">
                    <MoreVertical className="h-4 w-4 text-ink" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => router.push(`/deals/${deal.id}`)}>Lihat Detail</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => router.push(`/deals/${deal.id}?edit=1`)}>Ubah Deal</DropdownMenuItem>
                  {canDeleteDeal && (
                    <DropdownMenuItem
                      className="text-danger"
                      onSelect={() => {
                        setRemoveId(deal.id);
                        setConfirmation("");
                      }}
                    >
                      Hapus Permanen
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    [canDeleteDeal, router, dealLastActivity],
  );

  return (
    <SidebarProvider className="overflow-hidden lg:h-svh">
      <AppSidebar />
      <SidebarInset className="w-0 min-w-0 lg:min-h-0">
        <MobileRecordList
          title="Deals"
          addLabel="Tambah Deal"
          onAdd={() => setIsAddOpen(true)}
          search={search}
          onSearchChange={(value) => {
            setSearch(value);
            updateFilters({ search: value.trim() || undefined });
          }}
          searchPlaceholder="Cari nama, product, atau unit"
          stages={stages}
          stageId={filters.stageId}
          onStageChange={(stageId) => updateFilters({ stageId })}
          labels={leadLabels}
          labelId={filters.labelId}
          onLabelChange={(labelId) => updateFilters({ labelId })}
          items={mobileDealItems}
          total={pagination?.total ?? 0}
          isLoading={isLoading}
          errorText={isError ? "Gagal memuat data deal." : undefined}
          onLoadMore={
            pagination && mobileDealItems.length < pagination.total && (filters.limit ?? 10) < 100
              ? () => updateFilters({ limit: Math.min((filters.limit ?? 10) + 10, 100) })
              : undefined
          }
          emptyText="Belum ada deal yang cocok."
          onSelect={(item) => setQuickDealId(item.id)}
        />
        <div className="hidden md:block">
        <PageHeader
          title="Deals"
          actions={
            <Button
              type="button"
              onClick={() => setIsAddOpen(true)}
            >
              <Plus className="size-4" />
              Tambah Deal
            </Button>
          }
        />
        </div>
        <main className="hidden min-w-0 space-y-3 p-3 md:block lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:overflow-hidden">
          <Tabs value={tab} onValueChange={setTab} className="min-w-0 space-y-3 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
            <TabsList className="h-10 w-fit gap-0.5 overflow-hidden rounded-2xl border border-neutral-border bg-neutral-surface p-1 shadow-[0_1px_2px_rgba(16,24,40,0.06)]">
              <TabsTrigger
                value="list"
                className="h-8 gap-2 rounded-xl px-4 text-sm font-medium text-ink-tertiary transition-colors hover:text-ink-secondary data-[state=active]:bg-white data-[state=active]:font-semibold data-[state=active]:text-primary data-[state=active]:shadow-[0_1px_2px_rgba(16,24,40,0.08)]"
              >
                <List className="size-4" />
                List Deals
              </TabsTrigger>
              <TabsTrigger
                value="pipeline"
                className="h-8 gap-2 rounded-xl px-4 text-sm font-medium text-ink-tertiary transition-colors hover:text-ink-secondary data-[state=active]:bg-white data-[state=active]:font-semibold data-[state=active]:text-primary data-[state=active]:shadow-[0_1px_2px_rgba(16,24,40,0.08)]"
              >
                <Columns3 className="size-4" />
                Pipeline
              </TabsTrigger>
            </TabsList>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              <Kpi
                title="Total Deals"
                value={summary?.totalDeals ?? 0}
                Icon={FileText}
                className="border-blue-100 bg-blue-50/80"
                iconClassName="bg-blue-100 text-blue-600"
              />
              <Kpi
                title="Open Deals"
                value={summary?.openDeals ?? 0}
                Icon={Target}
                className="border-emerald-100 bg-emerald-50/80"
                iconClassName="bg-emerald-100 text-emerald-600"
              />
              <Kpi
                title="Estimated Value"
                value={formatCompactRupiah(summary?.estimatedValue ?? 0)}
                Icon={CircleDollarSign}
                className="border-violet-100 bg-violet-50/80"
                iconClassName="bg-violet-100 text-violet-600"
              />
              <Kpi
                title="Won Deals"
                value={summary?.wonDeals ?? 0}
                note={formatCompactRupiah(summary?.wonValue ?? 0)}
                Icon={Trophy}
                className="border-green-100 bg-green-50/80"
                iconClassName="bg-green-100 text-green-600"
              />
              <Kpi
                title="Lost Deals"
                value={summary?.lostDeals ?? 0}
                note={formatCompactRupiah(summary?.lostValue ?? 0)}
                Icon={X}
                className="border-rose-100 bg-rose-50/80"
                iconClassName="bg-rose-100 text-rose-600"
              />
            </div>
            {/* Satu kartu berisi judul, filter, dan isi tab — sama dengan halaman Leads. */}
            <Card className="gap-3 rounded-xl px-4 py-3 shadow-none lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
              <section>
                <div>
                <h2 className="text-lg font-semibold">
                  {tab === "list" ? "Deals Management" : "Deals Pipeline"}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {tab === "list"
                    ? "Kelola dan pantau progres transaksi dari Lead yang telah dikonversi."
                    : "Pantau progres penjualan (deals) berdasarkan fase transaksi."}
                </p>
                </div>
              </section>
              <div
                className={`min-w-0 grid items-start gap-2 sm:grid-cols-2 [&>div]:min-w-0 ${
                  tab === "list"
                    ? "lg:grid-cols-3 xl:grid-cols-[minmax(220px,1.6fr)_repeat(6,minmax(130px,1fr))]"
                    : "lg:grid-cols-3 xl:grid-cols-[minmax(220px,1.6fr)_repeat(5,minmax(130px,1fr))]"
                }`}
              >
                <div>
                  <p aria-hidden="true" className="invisible mb-1 block text-xs font-medium">Pencarian</p>
                  <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    className="h-9 pl-9 text-sm"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter")
                        updateFilters({ search: search.trim() || undefined });
                    }}
                    placeholder="Cari nama atau nomor HP..."
                  />
                  </div>
                </div>
                <div>
                  <FilterLabel>Product</FilterLabel>
                  <SearchableSelect
                    value={filters.projectId}
                    onChange={(value) => updateFilters({ projectId: value })}
                    placeholder="Semua Product"
                    options={(projects?.data ?? []).map((project) => ({ value: project.id, label: project.name }))}
                    loading={projectsLoading}
                    searchPlaceholder="Cari product..."
                    triggerClassName="h-9 text-sm"
                  />
                </div>
                {tab === "list" && (
                  <div>
                    <FilterLabel>Fase Deal</FilterLabel>
                    <SearchableSelect
                      value={filters.stageId}
                      onChange={(value) => updateFilters({ stageId: value })}
                      placeholder="Semua Fase"
                      options={stages.map((stage) => ({ value: stage.id, label: stage.name }))}
                      searchPlaceholder="Cari fase..."
                      triggerClassName="h-9 text-sm"
                    />
                  </div>
                )}
                <div>
                  <FilterLabel>Jenis Pembayaran</FilterLabel>
                  <SearchableSelect
                    value={filters.paymentMethod}
                    onChange={(value) => updateFilters({ paymentMethod: value as DealPaymentMethod | undefined })}
                    placeholder="Semua Jenis"
                    options={Object.entries(paymentLabels).map(([value, label]) => ({ value, label }))}
                    searchPlaceholder="Cari jenis..."
                    triggerClassName="h-9 text-sm"
                  />
                </div>
                <div>
                  <FilterLabel>Bank</FilterLabel>
                  <SearchableSelect
                    value={filters.bankName}
                    onChange={(value) => updateFilters({ bankName: value })}
                    placeholder="Semua Bank"
                    options={banks.map((bank) => ({ value: bank.name, label: bank.name }))}
                    searchPlaceholder="Cari bank..."
                    triggerClassName="h-9 text-sm"
                  />
                </div>
                <div>
                  <FilterLabel>Assigned Sales</FilterLabel>
                  <SearchableSelect
                    value={filters.assignedUserId}
                    onChange={(value) => updateFilters({ assignedUserId: value })}
                    placeholder="Semua Sales"
                    options={users.map((item) => ({ value: item.id, label: item.name || item.email }))}
                    searchPlaceholder="Cari sales..."
                    triggerClassName="h-9 text-sm"
                  />
                </div>
                <div>
                  <FilterLabel>Periode Deal</FilterLabel>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        title="Periode Deal (tanggal deal dibuat)"
                        className="h-9 w-full justify-start text-sm font-normal"
                      >
                        <CalendarDays className="mr-2 size-4 shrink-0 text-muted-foreground" />
                        <span className="min-w-0 truncate">{periodLabel}</span>
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent align="start" className="w-auto p-0">
                      <Calendar
                        mode="range"
                        numberOfMonths={2}
                        selected={dealPeriod}
                        onSelect={(range) =>
                          updateFilters({
                            startDate: range?.from
                              ? dateValue(range.from)
                              : undefined,
                            endDate: range?.to ? dateValue(range.to) : undefined,
                          })
                        }
                      />
                    </PopoverContent>
                  </Popover>
                </div>
              </div>
              <TabsContent value="list" className="lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
                <DataTable
                  columns={columns}
                  data={deals}
                  isLoading={isLoading}
                  errorMessage={isError ? "Gagal memuat daftar Deal. Coba muat ulang halaman." : undefined}
                  serverPagination={pagination ? {
                    meta: pagination,
                    page: pagination.page,
                    limit: pagination.limit,
                    onPageChange: (page) => updateFilters({ page }),
                    onLimitChange: (limit) => updateFilters({ limit, page: 1 }),
                    isLoading,
                  } : undefined}
                  showColumnSelector={false}
                  tableHeaderClassName="text-slate-700"
                  className="lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:gap-2"
                  tableContainerClassName="lg:min-h-0 lg:flex-1 [&_th]:!px-2 [&_td]:!px-2 [&_th]:!py-1.5 [&_td]:!py-1.5 [&_th]:!text-[11px] [&_td]:!text-[11px]"
                  compact
                  useColumnSizing
                  fillAvailableWidth
                />
              </TabsContent>
              <TabsContent value="pipeline" className="lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
                <DealsPipelineTab
                  filters={{
                    ...filters,
                    stageId: undefined,
                    page: undefined,
                    limit: undefined,
                  }}
                />
              </TabsContent>
            </Card>
          </Tabs>
        </main>
        <MobileQuickActionSheet
          item={quickItem}
          onOpenChange={(open) => !open && setQuickDealId(null)}
          phone={quickDeal?.lead?.customer?.phoneNumber}
          infos={[
            { label: "Unit", value: [quickDeal?.unit?.variant?.product?.name, quickDeal?.unit?.code].filter(Boolean).join(" - ") || "-" },
            { label: "Nilai Deal", value: quickDeal ? formatRupiah(quickDeal.amount ?? quickDeal.expectedAmount ?? 0) : "-" },
          ]}
          notes={quickDeal?.notes}
          lastActivity={dealLastActivity(quickDeal)}
          stageLabel="Fase Deal"
          stages={stages}
          currentStageId={quickDeal?.stageId}
          activityTypes={activityTypes.active}
          canUpdate={canUpdateDeal}
          saving={quickSaving}
          onSave={saveQuickAction}
        />
        {dealStageMove.dialogs}
      </SidebarInset>
      {isAddOpen && (
        <AddDealDialog
          onClose={() => setIsAddOpen(false)}
          onCreated={(deal) => router.push(`/deals/${deal.id}`)}
        />
      )}
      <ConfirmModal
        isOpen={!!removeId}
        onClose={() => setRemoveId(null)}
        onConfirm={async () => {
          if (removeId) {
            await deleteDeal(removeId);
            setRemoveId(null);
          }
        }}
        loading={isDeleting}
        title="Hapus Deal secara permanen?"
        description="Tindakan ini tidak dapat dibatalkan. Ketik HAPUS untuk mengonfirmasi."
        confirmLabel="Hapus permanen"
        confirmDisabled={confirmation !== "HAPUS"}
      >
        <Input
          aria-label="Konfirmasi hapus permanen"
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
          placeholder="Ketik HAPUS"
        />
      </ConfirmModal>
    </SidebarProvider>
  );
}
