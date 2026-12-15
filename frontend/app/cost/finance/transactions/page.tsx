"use client";

import { ArrowLeftRight, ArrowLeftToLine, ArrowRightToLine, CalendarDays, ChevronDown, Eye, Minus, Plus, Search, SlidersHorizontal, Wallet, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { DateRange } from "react-day-picker";
import { useAuth } from "@/components/auth/auth-provider";
import { PageHeader } from "@/components/PageHeader";
import { AppSidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TablePagination } from "@/components/ui/table-pagination";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useFinanceAccountList } from "@/hooks/use-finance-accounts";
import {
  type FinanceTransactionDetail,
  type FinanceTransactionSource,
  type FinanceTransactionStatus,
  type FinanceTransactionType,
  useFinanceTransactionList,
} from "@/hooks/use-finance-transactions";
import { errorMessage } from "@/hooks/use-projects";
import { formatRupiah } from "@/lib/helper";
import { hasPermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { StatusPill, TransactionDetailDialog } from "./components/transaction-detail-dialog";
import { TransactionDialog } from "./components/transaction-dialog";
import { ReferenceLink } from "./components/reference-link";
import { SOURCE_LABEL, STATUS_LABEL, TYPE_CLASS, TYPE_LABEL, accountLabel, formatTrxDate } from "./components/types";

const TITLE = "Transaksi Kas & Bank";
const ALL = "all";
type Tab = "ALL" | FinanceTransactionType;
const TABS: [Tab, string][] = [
  ["ALL", "Semua Transaksi"],
  ["INCOME", "Penerimaan"],
  ["EXPENSE", "Pengeluaran"],
  ["TRANSFER", "Transfer Antar Rekening"],
];

function SummaryCard({ icon: Icon, label, value, note, loading }: { icon: LucideIcon; label: string; value: number; note: string; loading?: boolean }) {
  return (
    <div className="rounded-xl border border-neutral-border bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="font-medium text-primary-pressed">{label}</p>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-surface text-primary">
          <Icon className="size-5" />
        </span>
      </div>
      {loading ? <Skeleton className="mt-3 h-8 w-44" /> : <p className="mt-3 truncate text-2xl font-bold text-primary-pressed tabular-nums">{formatRupiah(value)}</p>}
      <p className="mt-2 text-sm text-ink-muted">{note}</p>
    </div>
  );
}

/** Tanggal lokal sebagai YYYY-MM-DD (tanpa geser zona waktu). */
const dateValue = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
/** Awal tahun berjalan s.d. hari ini sebagai periode bawaan. */
function defaultRange(): DateRange {
  const today = new Date();
  return { from: new Date(today.getFullYear(), 0, 1), to: today };
}
const shortDate = (date: Date) => date.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
const rangeLabel = (range: DateRange | undefined) => (range?.from ? `${shortDate(range.from)} - ${shortDate(range.to ?? range.from)}` : "Semua periode");

type DialogState = { type: FinanceTransactionType; transaction?: FinanceTransactionDetail };

/** Transaksi kas & bank (Finance): penerimaan, pengeluaran, dan transfer beserta alur konfirmasinya. */
export default function FinanceTransactionsPage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const canView = hasPermission(user, "cost.finance.view");
  const canManage = hasPermission(user, "cost.finance.manage");
  const [tab, setTab] = useState<Tab>("ALL");
  const [range, setRange] = useState<DateRange | undefined>(defaultRange);
  const [query, setQuery] = useState("");
  const search = useDebouncedValue(query.trim(), 300);
  const [status, setStatus] = useState<FinanceTransactionStatus | undefined>();
  const [source, setSource] = useState<FinanceTransactionSource | undefined>();
  const [scope, setScope] = useState<"project" | "company" | undefined>();
  const [accountId, setAccountId] = useState<string | undefined>();
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const accounts = useFinanceAccountList({ page: 1, limit: 100 });
  const list = useFinanceTransactionList({
    page,
    limit,
    ...(tab !== "ALL" ? { type: tab } : {}),
    ...(search ? { search } : {}),
    ...(status ? { status } : {}),
    ...(source ? { source } : {}),
    ...(scope ? { scope } : {}),
    ...(accountId ? { accountId } : {}),
    ...(range?.from ? { from: dateValue(range.from), to: dateValue(range.to ?? range.from) } : {}),
  });

  useEffect(() => {
    if (!isLoading && user && !canView) router.replace("/cost");
  }, [canView, isLoading, router, user]);

  if (!canView) return null;
  const rows = list.data?.data ?? [];
  const summary = list.data?.summary;
  const filtered = Boolean(status || source || scope || accountId);
  const reset = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setPage(1);
  };

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <PageHeader
          title={TITLE}
          breadcrumbs={["Finance", TITLE]}
          actions={
            <Popover>
              <PopoverTrigger asChild>
                <Button type="button" variant="outline" className="h-10 gap-2 font-medium">
                  <CalendarDays className="size-4 text-ink-muted" />
                  {rangeLabel(range)}
                  <ChevronDown className="size-4 text-ink-muted" />
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-auto p-0">
                <Calendar mode="range" numberOfMonths={2} selected={range} onSelect={reset(setRange)} />
              </PopoverContent>
            </Popover>
          }
        />
        <div className="space-y-4 p-4">
          <div role="tablist" className="flex overflow-x-auto overflow-y-hidden border-b border-neutral-border bg-neutral-surface">
            {TABS.map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={tab === value}
                onClick={() => reset(setTab)(value)}
                className={cn(
                  "-mb-px shrink-0 cursor-pointer border-b-2 px-4 py-2 text-sm transition-colors",
                  tab === value ? "border-primary bg-primary-surface font-semibold text-primary" : "border-transparent text-ink-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <SummaryCard icon={ArrowLeftToLine} label="Total Penerimaan" value={Number(summary?.income.total ?? 0)} note={`${summary?.income.count ?? 0} Transaksi`} loading={list.isLoading} />
              <SummaryCard icon={ArrowRightToLine} label="Total Pengeluaran" value={Number(summary?.expense.total ?? 0)} note={`${summary?.expense.count ?? 0} Transaksi`} loading={list.isLoading} />
              <SummaryCard icon={ArrowLeftRight} label="Total Transfer" value={Number(summary?.transfer.total ?? 0)} note={`${summary?.transfer.count ?? 0} Transaksi`} loading={list.isLoading} />
              <SummaryCard icon={Wallet} label="Saldo Kas & Bank" value={Number(summary?.balance ?? 0)} note="Saldo seluruh rekening aktif" loading={list.isLoading} />
            </div>
            <p className="mt-2 text-xs text-ink-muted italic">Hanya menghitung transaksi yang sudah dikonfirmasi</p>
          </div>

          <section className="space-y-4 rounded-xl border border-neutral-border bg-white p-4">
            <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex items-center gap-2">
                <div className="relative w-full sm:w-80">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-subtle" />
                  <Input value={query} onChange={(event) => reset(setQuery)(event.target.value)} placeholder="Search" aria-label="Cari no. transaksi, keterangan, rekening, kategori, atau proyek" className="pl-9" />
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="outline" size="icon" className="relative size-9 shrink-0" aria-label="Filter transaksi">
                      <SlidersHorizontal className="size-4" />
                      {filtered && <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-primary" aria-hidden="true" />}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="max-h-[70vh] w-60 overflow-y-auto">
                    <DropdownMenuLabel>Status</DropdownMenuLabel>
                    <DropdownMenuRadioGroup value={status ?? ALL} onValueChange={(value) => reset(setStatus)(value === ALL ? undefined : (value as FinanceTransactionStatus))}>
                      <DropdownMenuRadioItem value={ALL}>Semua status</DropdownMenuRadioItem>
                      {(Object.keys(STATUS_LABEL) as FinanceTransactionStatus[]).map((key) => (
                        <DropdownMenuRadioItem key={key} value={key}>
                          {STATUS_LABEL[key]}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>Project</DropdownMenuLabel>
                    <DropdownMenuRadioGroup value={scope ?? ALL} onValueChange={(value) => reset(setScope)(value === ALL ? undefined : (value as "project" | "company"))}>
                      <DropdownMenuRadioItem value={ALL}>Semua transaksi</DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="project">Transaksi project</DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="company">Non-project</DropdownMenuRadioItem>
                    </DropdownMenuRadioGroup>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>Sumber</DropdownMenuLabel>
                    <DropdownMenuRadioGroup value={source ?? ALL} onValueChange={(value) => reset(setSource)(value === ALL ? undefined : (value as FinanceTransactionSource))}>
                      <DropdownMenuRadioItem value={ALL}>Semua sumber</DropdownMenuRadioItem>
                      {(Object.keys(SOURCE_LABEL) as FinanceTransactionSource[]).map((key) => (
                        <DropdownMenuRadioItem key={key} value={key}>
                          {SOURCE_LABEL[key]}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>Rekening</DropdownMenuLabel>
                    <DropdownMenuRadioGroup value={accountId ?? ALL} onValueChange={(value) => reset(setAccountId)(value === ALL ? undefined : value)}>
                      <DropdownMenuRadioItem value={ALL}>Semua rekening</DropdownMenuRadioItem>
                      {(accounts.data?.data ?? []).map((account) => (
                        <DropdownMenuRadioItem key={account.id} value={account.id}>
                          {account.name}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              {canManage && (
                <div className="flex flex-wrap gap-2">
                  {(tab === "ALL" || tab === "INCOME") && (
                    <Button type="button" size="action" onClick={() => setDialog({ type: "INCOME" })}>
                      <Plus className="size-4" />
                      Penerimaan Uang
                    </Button>
                  )}
                  {(tab === "ALL" || tab === "EXPENSE" || tab === "TRANSFER") && (
                    <Button type="button" size="action" onClick={() => setDialog({ type: "EXPENSE" })}>
                      <Minus className="size-4" />
                      Pengeluaran Uang
                    </Button>
                  )}
                  <Button type="button" size="action" variant="outline" className="border-primary text-primary hover:bg-primary-surface hover:text-primary" onClick={() => setDialog({ type: "TRANSFER" })}>
                    <ArrowLeftRight className="size-4" />
                    Transfer Antar Bank
                  </Button>
                </div>
              )}
            </div>

            <div className="overflow-x-auto rounded-xl border border-neutral-border">
              <Table className="min-w-[1080px]">
                <TableHeader>
                  <TableRow className="bg-neutral-surface">
                    <TableHead>No. Transaksi</TableHead>
                    <TableHead>Tanggal</TableHead>
                    <TableHead>Jenis</TableHead>
                    <TableHead>Keterangan</TableHead>
                    <TableHead>Rekening</TableHead>
                    <TableHead>Referensi</TableHead>
                    <TableHead>Nominal</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-24 border-l border-neutral-border text-center">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {list.isLoading ? (
                    Array.from({ length: 4 }, (_, index) => (
                      <TableRow key={index}>
                        <TableCell colSpan={9}>
                          <Skeleton className="h-6 w-full" />
                        </TableCell>
                      </TableRow>
                    ))
                  ) : list.isError ? (
                    <TableRow>
                      <TableCell colSpan={9} className="py-12 text-center text-sm text-ink-muted">
                        {errorMessage(list.error, "Gagal memuat transaksi.")}
                        <button type="button" className="ml-1 cursor-pointer font-medium text-danger underline" onClick={() => list.refetch()}>
                          Coba lagi
                        </button>
                      </TableCell>
                    </TableRow>
                  ) : rows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="py-12 text-center text-sm text-ink-muted">
                        {search || filtered ? "Tidak ada transaksi yang cocok." : "Belum ada transaksi pada periode ini."}
                      </TableCell>
                    </TableRow>
                  ) : (
                    rows.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell className="whitespace-nowrap tabular-nums">{row.number}</TableCell>
                        <TableCell className="whitespace-nowrap">{formatTrxDate(row.transactionDate)}</TableCell>
                        <TableCell className={cn("font-medium", TYPE_CLASS[row.type])}>{TYPE_LABEL[row.type]}</TableCell>
                        <TableCell className="max-w-56">
                          <p className="truncate" title={row.description ?? undefined}>
                            {row.description || row.category?.name || "-"}
                          </p>
                          {row.project && <p className="truncate text-xs text-ink-muted">Proyek: {row.project.name}</p>}
                        </TableCell>
                        <TableCell className="max-w-48 truncate" title={accountLabel(row)}>
                          {accountLabel(row)}
                        </TableCell>
                        <TableCell className="max-w-56 truncate">
                          <ReferenceLink row={row} />
                        </TableCell>
                        <TableCell className="whitespace-nowrap tabular-nums">{formatRupiah(Number(row.amount))}</TableCell>
                        <TableCell>
                          <StatusPill status={row.status} />
                        </TableCell>
                        <TableCell className="border-l border-neutral-border text-center">
                          <Button type="button" variant="outline" size="icon-sm" aria-label={`Detail ${row.number}`} onClick={() => setDetailId(row.id)}>
                            <Eye className="size-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            {list.data && list.data.meta.total > 0 && (
              <TablePagination
                page={page}
                limit={limit}
                total={list.data.meta.total}
                totalPages={list.data.meta.totalPages}
                rowCount={rows.length}
                onPageChange={setPage}
                onLimitChange={(value) => {
                  setLimit(value);
                  setPage(1);
                }}
              />
            )}
          </section>
        </div>

        {detailId && (
          <TransactionDetailDialog
            id={detailId}
            onClose={() => setDetailId(null)}
            onEdit={(transaction) => {
              setDetailId(null);
              setDialog({ type: transaction.type, transaction });
            }}
          />
        )}
        {dialog && <TransactionDialog type={dialog.type} transaction={dialog.transaction} onClose={() => setDialog(null)} />}
      </SidebarInset>
    </SidebarProvider>
  );
}
