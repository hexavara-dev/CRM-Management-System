"use client";

import { LostReviewDialog } from "./lost-review-dialog";
import { customerName, LOST_STATUS_LABELS, LostTable, STATUS_CLASS } from "./lost-table";
import { type MobileRecordItem, MobileRecordList } from "@/components/crm/mobile-record-list";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { AppSidebar } from "@/components/Sidebar";
import { Badge } from "@/components/ui/badge";
import { Breadcrumb, BreadcrumbItem, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Input } from "@/components/ui/input";
import { KpiCard } from "@/components/ui/kpi-card";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { type LostDealRow, useDealLostRequests } from "@/hooks/use-deal-lost-requests";
import { useUsers } from "@/hooks/use-users";
import { formatRupiah, formatRupiahCompact } from "@/lib/helper";
import { hasPermission } from "@/lib/permissions";
import type { DealLostRequestStatus } from "@/types/deal";
import { CircleDollarSign, Clock3, Search, ShieldX, XCircle } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

type StatusTab = "all" | DealLostRequestStatus;

const PERIODS = [
  { value: "7", label: "7 hari terakhir" },
  { value: "30", label: "30 hari terakhir" },
  { value: "90", label: "90 hari terakhir" },
  { value: "365", label: "1 tahun terakhir" },
];

/** Filter dropdown yang dapat dicari dengan label; nilai kosong berarti "Semua". */
function LostFilter({ label, value, allLabel, options, loading, onChange }: { label: string; value: string; allLabel: string; options: { value: string; label: string }[]; loading?: boolean; onChange: (value: string) => void }) {
  return (
    <div className="min-w-0">
      <p className="mb-1 text-xs font-medium text-foreground">{label}</p>
      <SearchableSelect value={value || undefined} onChange={(next) => onChange(next ?? "")} placeholder={allLabel} options={options} loading={loading} searchPlaceholder="Cari..." triggerClassName="h-9 w-full bg-white text-sm" />
    </div>
  );
}

/** Tanggal lokal browser (YYYY-MM-DD), bukan UTC, agar "N hari terakhir" tidak bergeser sehari. */
const isoDaysAgo = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

export default function LostDealsPage() {
  const { user } = useAuth();
  const canReview = hasPermission(user, "deals.approve");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [tab, setTab] = useState<StatusTab>("PENDING");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [reason, setReason] = useState("");
  const [requestedById, setRequestedById] = useState("");
  const [period, setPeriod] = useState("");
  const [reviewing, setReviewing] = useState<LostDealRow | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const params = useMemo(
    () => ({
      page,
      limit,
      status: tab === "all" ? undefined : tab,
      search: search || undefined,
      reason: reason || undefined,
      requestedById: requestedById || undefined,
      from: period ? isoDaysAgo(Number(period)) : undefined,
    }),
    [page, limit, tab, search, reason, requestedById, period],
  );
  const lost = useDealLostRequests(params);
  const { users } = useUsers();
  const rows = lost.data?.data ?? [];
  const summary = lost.data?.summary ?? { pending: 0, approved: 0, rejected: 0, lostValue: 0 };
  const resetPage = () => setPage(1);
  const router = useRouter();
  const mobileItems: MobileRecordItem[] = rows.map((row) => ({
    id: row.id,
    href: row.deal ? `/deals/${row.deal.id}` : "/deals/lost",
    name: customerName(row),
    lines: [
      [row.deal?.unit?.variant?.product?.name, row.deal?.unit?.code].filter(Boolean).join(" - "),
      `${formatRupiah(Number(row.deal?.amount ?? row.deal?.expectedAmount ?? 0))} · ${row.reason}`,
    ],
    badge: <span className={`rounded-md px-2 py-0.5 text-sm font-medium ${STATUS_CLASS[row.status]}`}>{LOST_STATUS_LABELS[row.status]}</span>,
    time: row.requestedAt,
  }));
  // Ketuk card: verifikasi bila boleh, selain itu buka detail Deal.
  const selectMobileItem = (item: MobileRecordItem) => {
    const row = rows.find((entry) => entry.id === item.id);
    if (!row) return;
    if (row.status === "PENDING" && canReview && row.requestedBy.id !== user?.id) setReviewing(row);
    else if (row.deal) router.push(`/deals/${row.deal.id}`);
  };

  const review = async (decision: "approve" | "reject", reviewNotes: string) => {
    if (!reviewing?.deal) return;
    try {
      await lost.review({ dealId: reviewing.deal.id, requestId: reviewing.id, decision, reviewNotes });
      setReviewing(null);
    } catch {
      // Toast ditangani mutation; dialog tetap terbuka.
    }
  };

  const tabs: { value: StatusTab; label: string; total: number }[] = [
    { value: "PENDING", label: LOST_STATUS_LABELS.PENDING, total: summary.pending },
    { value: "APPROVED", label: LOST_STATUS_LABELS.APPROVED, total: summary.approved },
    { value: "REJECTED", label: LOST_STATUS_LABELS.REJECTED, total: summary.rejected },
    { value: "all", label: "Semua Pengajuan", total: summary.pending + summary.approved + summary.rejected },
  ];

  return (
    <SidebarProvider className="overflow-hidden lg:h-svh">
      <AppSidebar />
      <SidebarInset className="w-0 min-w-0 lg:min-h-0">
        <MobileRecordList
          title="Lost Deals"
          addLabel=""
          search={searchInput}
          onSearchChange={setSearchInput}
          searchPlaceholder="Cari customer, No. HP, No. Deal"
          stages={tabs.filter((item) => item.value !== "all").map((item) => ({ id: item.value, name: `${item.label} (${item.total})` }))}
          stageId={tab === "all" ? undefined : tab}
          onStageChange={(value) => {
            setTab((value as StatusTab | undefined) ?? "all");
            resetPage();
          }}
          items={mobileItems}
          total={lost.data?.total ?? 0}
          isLoading={lost.isLoading}
          errorText={lost.isError ? "Data Lost Deals gagal dimuat." : undefined}
          onLoadMore={mobileItems.length < (lost.data?.total ?? 0) && limit < 100 ? () => { setLimit(Math.min(limit + 10, 100)); resetPage(); } : undefined}
          emptyText="Belum ada pengajuan Lost."
          onSelect={selectMobileItem}
        />
        <header className="hidden h-16 shrink-0 items-center gap-2 border-b bg-background px-4 md:flex">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-2 h-8 !self-center" />
          <Breadcrumb className="mt-1">
            <BreadcrumbList className="text-xs">
              <BreadcrumbItem>Deals Management</BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem><BreadcrumbPage>Lost Deals</BreadcrumbPage></BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        </header>
        <main className="hidden bg-[#fafcff] p-3 md:block lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:overflow-hidden">
          <div className="mx-auto max-w-7xl space-y-3 lg:flex lg:min-h-0 lg:w-full lg:flex-1 lg:flex-col">
            <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <KpiCard title="Menunggu Verifikasi" value={summary.pending} note="Pengajuan" Icon={Clock3} className="border-amber-100 bg-amber-50/80" iconClassName="bg-amber-100 text-amber-600" />
              <KpiCard title="Disetujui (Lost)" value={summary.approved} note="Deal" Icon={XCircle} className="border-rose-100 bg-rose-50/80" iconClassName="bg-rose-100 text-rose-600" />
              <KpiCard title="Ditolak" value={summary.rejected} note="Pengajuan" Icon={ShieldX} className="border-slate-200 bg-slate-50/80" iconClassName="bg-slate-200 text-slate-700" />
              <div title={formatRupiah(summary.lostValue)}>
                <KpiCard title="Nilai Deal Lost" value={formatRupiahCompact(summary.lostValue)} note="Disetujui" Icon={CircleDollarSign} className="border-blue-100 bg-blue-50/80" iconClassName="bg-blue-100 text-blue-600" />
              </div>
            </section>

            <nav aria-label="Status pengajuan Lost" className="grid grid-cols-4 border-b border-[#E4E7EC] bg-white">
              {tabs.map(({ value, label, total }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    setTab(value);
                    resetPage();
                  }}
                  className={`flex min-w-0 items-center justify-center gap-1.5 border-b-2 px-2 py-2.5 text-center text-xs font-semibold transition-colors ${tab === value ? "border-[#1980C0] text-[#1980C0]" : "border-transparent text-[#667085] hover:text-[#344054]"}`}
                >
                  <span className="truncate">{label}</span>
                  <Badge className="h-5 min-w-5 rounded-lg border-0 bg-[#E7F0FF] px-1 text-[10px] font-semibold text-[#0B63F6]">{total}</Badge>
                </button>
              ))}
            </nav>

            <section className="grid items-end gap-3 rounded-xl border border-[#E4E7EC] bg-white p-3 sm:grid-cols-2 lg:grid-cols-[minmax(220px,1.6fr)_repeat(3,minmax(150px,1fr))]">
              <div className="relative sm:col-span-2 lg:col-span-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} className="h-9 bg-white pl-9" maxLength={100} placeholder="Cari customer, No. HP, No. Deal..." aria-label="Cari pengajuan Lost" />
              </div>
              <LostFilter label="Alasan" value={reason} allLabel="Semua Alasan" options={(lost.data?.reasons ?? []).map((item) => ({ value: item, label: item }))} onChange={(next) => { setReason(next); resetPage(); }} />
              <LostFilter label="Diajukan oleh" value={requestedById} allLabel="Semua User" options={users.map((item) => ({ value: item.id, label: item.name || item.email }))} onChange={(next) => { setRequestedById(next); resetPage(); }} />
              <LostFilter label="Periode Pengajuan" value={period} allLabel="Semua Periode" options={PERIODS} onChange={(next) => { setPeriod(next); resetPage(); }} />
            </section>

            {lost.isError && (
              <p className="rounded-lg border border-[#FECDCA] bg-[#FEF3F2] px-3 py-2 text-xs text-[#B42318]">Data Lost Deals gagal dimuat. Coba muat ulang halaman.</p>
            )}

            <section className="lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
              <LostTable
                rows={rows}
                total={lost.data?.total ?? 0}
                page={page}
                limit={limit}
                isLoading={lost.isLoading}
                canReview={canReview}
                currentUserId={user?.id}
                onPageChange={setPage}
                onLimitChange={(next) => { setLimit(next); resetPage(); }}
                onReview={setReviewing}
              />
            </section>
          </div>
        </main>
        <LostReviewDialog request={reviewing} saving={lost.isReviewing} onClose={() => setReviewing(null)} onReview={review} />
      </SidebarInset>
    </SidebarProvider>
  );
}
