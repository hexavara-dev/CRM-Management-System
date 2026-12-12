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
import { Checkbox } from "@/components/ui/checkbox";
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
  type LucideIcon,
  MoreVertical,
  Plus,
  Search,
  SlidersHorizontal,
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
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { DateRange } from "react-day-picker";

const HIDDEN_STAGES_KEY = "deals-pipeline-hidden-stages";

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

function Kpi({
  title,
  value,
  note,
  Icon,
  className,
  iconClassName,
}: {
  title: string;
  value: string | number;
  note?: string;
  Icon: LucideIcon;
  className: string;
  iconClassName: string;
}) {
  return (
    <Card className={`min-w-0 overflow-hidden border p-2.5 ${className}`}>
      <div className="flex items-stretch gap-2">
        <span
          className={`flex w-9 shrink-0 items-center justify-center self-stretch rounded-lg ${iconClassName}`}
        >
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">{title}</p>
          <div className="mt-1 flex min-w-0 items-baseline gap-2">
            <p className="whitespace-nowrap text-lg font-bold leading-tight text-foreground tabular-nums">
              {value}
            </p>
            {note && (
              <p className="min-w-0 whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                {note}
              </p>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}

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
  const { deals, pagination, summary, isLoading, isError, deleteDeal, isDeleting } =
    useDeals(filters);
  const { data: configuredStages = [] } = usePipelineStages("deal");
  const { data: projects, isLoading: projectsLoading } = useAllProjects();
  const { users } = useUsers();
  const { user } = useAuth();
  // Sama dengan backend: hapus permanen hanya untuk owner dengan deals.update.
  const canDeleteDeal = user?.role === "owner" && hasPermission(user, "deals.update");
  const { data: banks = [] } = useFinancingBanks(true);
  const [hiddenStageIds, setHiddenStageIds] = useState<string[]>([]);
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(HIDDEN_STAGES_KEY);
      if (saved) setHiddenStageIds(JSON.parse(saved) as string[]);
    } catch {
      // abaikan data tersimpan yang rusak
    }
  }, []);
  const updateHiddenStages = (next: string[]) => {
    setHiddenStageIds(next);
    window.localStorage.setItem(HIDDEN_STAGES_KEY, JSON.stringify(next));
  };
  const stages = useMemo(
    () => configuredStages.filter((stage) => stage.isActive),
    [configuredStages],
  );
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
    : "Pilih rentang tanggal";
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
                className="block break-words font-semibold text-[#141B34] hover:text-[#0B63F6]"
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
        header: "Product / Unit",
        size: 200,
        cell: ({ row }) => {
          const product = row.original.unit?.variant.product.name;
          return (
            <div className="space-y-1">
              {product ? (
                <span title={product} className="block max-w-full truncate rounded-md bg-[#E7F0FF] px-2 py-1 text-[11px] font-medium text-[#0B63F6]">
                  {product}
                </span>
              ) : (
                <span>-</span>
              )}
              {row.original.unit?.code && <p className="text-[10px] text-muted-foreground">Unit {row.original.unit.code}</p>}
            </div>
          );
        },
      },
      {
        id: "amount",
        header: "Harga Deals",
        size: 130,
        cell: ({ row }) => (
          <span className="whitespace-nowrap font-semibold text-[#141B34]">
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
              className="whitespace-nowrap font-semibold text-[#141B34]"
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
                    <MoreVertical className="h-4 w-4 text-[#141B34]" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => router.push(`/deals/${deal.id}`)}>Lihat Detail</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => router.push(`/deals/${deal.id}?edit=1`)}>Ubah Deal</DropdownMenuItem>
                  {canDeleteDeal && (
                    <DropdownMenuItem
                      className="text-[#D92D20]"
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
    [canDeleteDeal, router],
  );

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0 min-w-0">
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
        <main className="min-w-0 space-y-3 p-3 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:overflow-hidden">
          <Tabs value={tab} onValueChange={setTab} className="min-w-0 space-y-3 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
            <TabsList className="h-10 w-fit gap-0.5 overflow-hidden rounded-2xl border border-[#E4E7EC] bg-[#F7F8FA] p-1 shadow-[0_1px_2px_rgba(16,24,40,0.06)]">
              <TabsTrigger
                value="list"
                className="h-8 gap-2 rounded-xl px-4 text-sm font-medium text-[#667085] transition-colors hover:text-[#344054] data-[state=active]:bg-white data-[state=active]:font-semibold data-[state=active]:text-[#0B63F6] data-[state=active]:shadow-[0_1px_2px_rgba(16,24,40,0.08)]"
              >
                <List className="size-4" />
                List Deals
              </TabsTrigger>
              <TabsTrigger
                value="pipeline"
                className="h-8 gap-2 rounded-xl px-4 text-sm font-medium text-[#667085] transition-colors hover:text-[#344054] data-[state=active]:bg-white data-[state=active]:font-semibold data-[state=active]:text-[#0B63F6] data-[state=active]:shadow-[0_1px_2px_rgba(16,24,40,0.08)]"
              >
                <Columns3 className="size-4" />
                Pipeline
              </TabsTrigger>
            </TabsList>
            <section className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
              <h2 className="text-base font-semibold">
                {tab === "list" ? "Deals Management" : "Deals Pipeline"}
              </h2>
              <p className="text-sm text-muted-foreground">
                {tab === "list"
                  ? "Kelola dan pantau progres transaksi dari Lead yang telah dikonversi."
                  : "Pantau progres penjualan (deals) berdasarkan fase transaksi."}
              </p>
              </div>
            </section>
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
            <div
              className={`min-w-0 grid items-start gap-3 rounded-xl border border-[#E4E7EC] bg-white p-3 sm:grid-cols-2 [&>div]:min-w-0 ${
                tab === "list"
                  ? "xl:grid-cols-[minmax(0,1.8fr)_minmax(0,1.5fr)_repeat(5,minmax(0,1fr))]"
                  : "xl:grid-cols-[minmax(0,1.8fr)_minmax(0,1.5fr)_repeat(4,minmax(0,1fr))_minmax(0,auto)]"
              } xl:[&_[data-slot=select-trigger]]:h-8 xl:[&_[data-slot=select-trigger]]:text-xs xl:[&_[data-slot=input]]:h-8 xl:[&_[data-slot=input]]:text-xs`}
            >
              <div className="relative pt-[21px]">
                <Search className="absolute left-3 top-[31px] size-4 text-muted-foreground" />
                <Input
                  className="pl-9"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter")
                      updateFilters({ search: search.trim() || undefined });
                  }}
                  placeholder="Cari nama customer atau nomor HP…"
                />
              </div>
              <div>
                <FilterLabel>Periode Deal</FilterLabel>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full justify-start font-normal"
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
              {tab === "pipeline" && (
                <div className="pt-[21px]">
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        title="Pilih kolom fase yang ditampilkan"
                        className="h-8 text-xs"
                      >
                        <SlidersHorizontal className="size-4" />
                        Columns
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent align="end" className="w-56 space-y-1 p-2">
                      <p className="px-1 pb-1 text-xs font-medium text-muted-foreground">
                        Kolom fase yang ditampilkan
                      </p>
                      {stages.map((stage) => {
                        const visible = !hiddenStageIds.includes(stage.id);
                        const onlyVisible =
                          visible && stages.length - hiddenStageIds.length <= 1;
                        return (
                          <label
                            key={stage.id}
                            className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1.5 text-sm hover:bg-muted"
                          >
                            <Checkbox
                              checked={visible}
                              disabled={onlyVisible}
                              onCheckedChange={(checked) =>
                                updateHiddenStages(
                                  checked
                                    ? hiddenStageIds.filter((id) => id !== stage.id)
                                    : [...hiddenStageIds, stage.id],
                                )
                              }
                            />
                            {stage.name}
                          </label>
                        );
                      })}
                    </PopoverContent>
                  </Popover>
                </div>
              )}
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
            <TabsContent value="pipeline" className="lg:min-h-0 lg:flex-1">
              <DealsPipelineTab
                filters={{
                  ...filters,
                  stageId: undefined,
                  page: undefined,
                  limit: undefined,
                }}
                hiddenStageIds={hiddenStageIds}
              />
            </TabsContent>
          </Tabs>
        </main>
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
