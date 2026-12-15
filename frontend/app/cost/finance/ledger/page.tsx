"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { CalendarDays, ChevronDown, CircleDollarSign, Diamond, Download, IdCard, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { DateRange } from "react-day-picker";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import { PageHeader } from "@/components/PageHeader";
import { AppSidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { DataTable } from "@/components/ui/data-table";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useFinanceAccountList } from "@/hooks/use-finance-accounts";
import { type FinanceLedger, type FinanceLedgerRow, fetchFinanceLedgerAll, useFinanceLedger } from "@/hooks/use-finance-ledger";
import type { FinanceTransactionDetail, FinanceTransactionStatus, FinanceTransactionType } from "@/hooks/use-finance-transactions";
import { errorMessage } from "@/hooks/use-projects";
import { formatRupiah } from "@/lib/helper";
import { hasPermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { ReferenceLink } from "../transactions/components/reference-link";
import { StatusPill, TransactionDetailDialog } from "../transactions/components/transaction-detail-dialog";
import { TransactionDialog } from "../transactions/components/transaction-dialog";
import { FILTER_BOX, FilterBar, FilterFace, SummaryCard, dateValue, downloadBlob, shortDate } from "../components/report-ui";
import { SOURCE_LABEL, STATUS_LABEL, TYPE_LABEL, formatTrxDate } from "../transactions/components/types";

const TITLE = "Buku Besar";
const ALL = "all";

/** Bulan berjalan sebagai periode bawaan. */
function defaultRange(): DateRange {
  const today = new Date();
  return { from: new Date(today.getFullYear(), today.getMonth(), 1), to: new Date(today.getFullYear(), today.getMonth() + 1, 0) };
}
const rangeLabel = (range: DateRange | undefined) => (range?.from ? `${shortDate(range.from)} - ${shortDate(range.to ?? range.from)}` : "Pilih periode");
const accountTitle = (account: { name: string; code: string; accountNumber: string | null }) => `${account.name} (${account.accountNumber || account.code})`;
const amountOrDash = (value: string) => (Number(value) ? formatRupiah(Number(value)) : "-");

/** File Excel buku besar: identitas rekening, ringkasan saldo, lalu tabel mutasi. */
async function exportLedger(ledger: FinanceLedger, period: string) {
  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(TITLE);
  sheet.views = [{ showGridLines: false }];
  const money = (value: string | null) => (value === null ? "-" : Number(value));
  sheet.addRow([TITLE]).font = { bold: true, size: 14 };
  sheet.addRow(["Rekening", accountTitle(ledger.account)]);
  sheet.addRow(["Periode", period]);
  sheet.addRow([]);
  for (const [label, value] of [
    ["Saldo Awal", ledger.summary.openingBalance],
    ["Total Debit", ledger.summary.totalDebit],
    ["Total Kredit", ledger.summary.totalCredit],
    ["Saldo Akhir", ledger.summary.closingBalance],
  ] as const) {
    sheet.addRow([label, Number(value)]).getCell(2).numFmt = "#,##0.00";
  }
  sheet.addRow([]);
  const header = sheet.addRow(["Tanggal", "No. Transaksi", "Jenis", "Keterangan", "Referensi", "Proyek", "Debit", "Kredit", "Saldo", "Status"]);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2D86B9" } };
  for (const row of ledger.data) {
    const added = sheet.addRow([
      formatTrxDate(row.transactionDate),
      row.number,
      TYPE_LABEL[row.type],
      row.description || row.category?.name || "-",
      row.reference ? SOURCE_LABEL[row.reference.source] : "-",
      row.project?.name ?? "-",
      Number(row.debit),
      Number(row.credit),
      money(row.balance),
      STATUS_LABEL[row.status],
    ]);
    for (const column of [7, 8, 9]) added.getCell(column).numFmt = "#,##0.00";
  }
  const widths = [14, 20, 14, 40, 14, 24, 18, 18, 18, 20];
  sheet.columns.forEach((column, index) => {
    column.width = widths[index] ?? 16;
  });
  const buffer = await workbook.xlsx.writeBuffer();
  downloadBlob(new Blob([new Uint8Array(buffer as ArrayBuffer)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `buku-besar-${ledger.account.code}.xlsx`);
}

/** Buku besar per rekening kas & bank: saldo awal, mutasi debit/kredit, dan saldo berjalan. */
export default function FinanceLedgerPage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const canView = hasPermission(user, "cost.finance.view");
  const [range, setRange] = useState<DateRange | undefined>(defaultRange);
  const [accountId, setAccountId] = useState<string | undefined>();
  const [type, setType] = useState<FinanceTransactionType | undefined>();
  const [status, setStatus] = useState<FinanceTransactionStatus | undefined>();
  const [query, setQuery] = useState("");
  const search = useDebouncedValue(query.trim(), 300);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [exporting, setExporting] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [editing, setEditing] = useState<FinanceTransactionDetail | null>(null);

  const accounts = useFinanceAccountList({ page: 1, limit: 100 });
  const accountRows = accounts.data?.data ?? [];
  const options = accountRows.map((account) => ({
    value: account.id,
    label: account.name,
    hint: [account.accountNumber || account.code, account.isActive ? null : "Nonaktif"].filter(Boolean).join(" · "),
  }));
  // Rekening aktif pertama sebagai pilihan bawaan.
  const selectedAccount = accountId ?? (accountRows.find((account) => account.isActive) ?? accountRows[0])?.id;

  const base = selectedAccount && range?.from
    ? {
        accountId: selectedAccount,
        from: dateValue(range.from),
        to: dateValue(range.to ?? range.from),
        ...(type ? { type } : {}),
        ...(status ? { status } : {}),
        ...(search ? { search } : {}),
      }
    : null;
  const ledger = useFinanceLedger(base ? { ...base, page, limit } : null);

  const columns = useMemo<ColumnDef<FinanceLedgerRow>[]>(
    () => [
      { id: "date", header: "Tanggal", cell: ({ row }) => <span className="whitespace-nowrap">{formatTrxDate(row.original.transactionDate)}</span> },
      {
        id: "number",
        header: "No. Transaksi",
        cell: ({ row }) => (
          <button type="button" className="cursor-pointer whitespace-nowrap tabular-nums hover:text-primary hover:underline" onClick={() => setDetailId(row.original.id)}>
            {row.original.number}
          </button>
        ),
      },
      {
        id: "description",
        header: "Keterangan",
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="max-w-64 min-w-0">
              <p className="truncate" title={item.description ?? undefined}>
                {item.description || item.category?.name || "-"}
              </p>
              <p className="truncate text-xs text-ink-muted">
                {TYPE_LABEL[item.type]}
                {item.counterAccount ? ` · ${Number(item.credit) ? "ke" : "dari"} ${item.counterAccount.name}` : ""}
              </p>
            </div>
          );
        },
      },
      { id: "reference", header: "Referensi", cell: ({ row }) => <div className="max-w-56 truncate"><ReferenceLink row={row.original} /></div> },
      { id: "project", header: "Proyek", cell: ({ row }) => <div className="max-w-48 truncate" title={row.original.project?.name}>{row.original.project?.name ?? "-"}</div> },
      { id: "debit", header: "Debit", cell: ({ row }) => <span className="whitespace-nowrap tabular-nums">{amountOrDash(row.original.debit)}</span> },
      { id: "credit", header: "Kredit", cell: ({ row }) => <span className="whitespace-nowrap tabular-nums">{amountOrDash(row.original.credit)}</span> },
      {
        id: "balance",
        header: "Saldo",
        cell: ({ row }) => <span className="whitespace-nowrap font-medium tabular-nums">{row.original.balance === null ? "-" : formatRupiah(Number(row.original.balance))}</span>,
      },
      { id: "status", header: "Status", cell: ({ row }) => <StatusPill status={row.original.status} /> },
    ],
    [],
  );

  useEffect(() => {
    if (!isLoading && user && !canView) router.replace("/cost");
  }, [canView, isLoading, router, user]);

  if (!canView) return null;
  const data = ledger.data;
  const rows = data?.data ?? [];
  const noAccounts = !accounts.isLoading && !accountRows.length;
  const reset = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setPage(1);
  };
  const resetFilters = () => {
    setRange(defaultRange());
    setType(undefined);
    setStatus(undefined);
    setQuery("");
    setPage(1);
  };
  const handleExport = async () => {
    if (!base) return;
    setExporting(true);
    try {
      await exportLedger(await fetchFinanceLedgerAll(base), rangeLabel(range));
      toast.success("Buku besar berhasil diekspor ke Excel.");
    } catch (error) {
      toast.error(errorMessage(error, "Gagal mengekspor buku besar."));
    } finally {
      setExporting(false);
    }
  };

  return (
    <SidebarProvider className="overflow-hidden lg:h-svh">
      <AppSidebar />
      <SidebarInset className="w-0 min-w-0 lg:min-h-0">
        <PageHeader
          title={TITLE}
          breadcrumbs={["Finance", TITLE]}
          actions={
            <Button type="button" size="action" variant="outline" className="border-primary text-primary hover:bg-primary-surface hover:text-primary" disabled={!data || exporting} onClick={handleExport}>
              <Download className="size-4" />
              {exporting ? "Mengekspor..." : "Export Excel"}
            </Button>
          }
        />
        <main className="space-y-4 p-4 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:overflow-hidden">
          <FilterBar>
            <Popover>
              <PopoverTrigger asChild>
                <button type="button" className={cn(FILTER_BOX, "flex cursor-pointer items-center lg:w-60 lg:shrink-0")}>
                  <FilterFace icon={CalendarDays} label="Periode">
                    {rangeLabel(range)}
                  </FilterFace>
                  <ChevronDown className="size-4 shrink-0 opacity-50" />
                </button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-auto p-0">
                <Calendar mode="range" numberOfMonths={2} selected={range} onSelect={reset(setRange)} />
              </PopoverContent>
            </Popover>
            <SearchableSelect
              value={selectedAccount}
              onChange={(value) => value && reset(setAccountId)(value)}
              label="Akun"
              placeholder={accounts.isLoading ? "Memuat rekening..." : accountRows.length ? "Pilih rekening" : "Belum ada rekening"}
              options={options}
              loading={accounts.isLoading}
              disabled={!accountRows.length}
              clearable={false}
              icon={IdCard}
              className="lg:w-60 lg:shrink-0"
              triggerClassName="h-full min-h-11 gap-2.5 rounded-lg border-neutral-border bg-white px-3 py-1.5 text-sm font-medium text-primary-pressed shadow-none"
              searchPlaceholder="Cari rekening..."
            />
            <Select value={type ?? ALL} onValueChange={(value) => reset(setType)(value === ALL ? undefined : (value as FinanceTransactionType))}>
              <SelectTrigger className={cn(FILTER_BOX, "lg:w-48 lg:shrink-0")} aria-label="Jenis transaksi">
                <FilterFace icon={CircleDollarSign} label="Jenis Transaksi">
                  <SelectValue />
                </FilterFace>
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectItem value={ALL}>Semua</SelectItem>
                {(Object.keys(TYPE_LABEL) as FinanceTransactionType[]).map((key) => (
                  <SelectItem key={key} value={key}>
                    {TYPE_LABEL[key]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={status ?? ALL} onValueChange={(value) => reset(setStatus)(value === ALL ? undefined : (value as FinanceTransactionStatus))}>
              <SelectTrigger className={cn(FILTER_BOX, "lg:w-52 lg:shrink-0")} aria-label="Status transaksi">
                <FilterFace icon={Diamond} label="Status">
                  <SelectValue />
                </FilterFace>
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectItem value={ALL}>Semua</SelectItem>
                {(Object.keys(STATUS_LABEL) as FinanceTransactionStatus[]).map((key) => (
                  <SelectItem key={key} value={key}>
                    {STATUS_LABEL[key]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="relative min-w-0 lg:flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
              <Input
                value={query}
                onChange={(event) => reset(setQuery)(event.target.value)}
                placeholder="Cari Nomor Referensi"
                aria-label="Cari nomor transaksi, keterangan, atau proyek"
                className="h-full min-h-11 rounded-lg border-neutral-border bg-white pl-9"
              />
            </div>
            <Button type="button" variant="outline" className="h-auto min-h-11 shrink-0 rounded-lg bg-white px-4 font-semibold text-primary hover:bg-primary-surface hover:text-primary" onClick={resetFilters}>
              Reset
            </Button>
          </FilterBar>

          {noAccounts ? (
            <section className="rounded-xl border border-neutral-border bg-white py-12 text-center text-sm text-ink-muted">
              Belum ada rekening kas & bank. Tambahkan rekening di Master Data terlebih dulu.
            </section>
          ) : (
            <>
              <div className="space-y-3">
                {data ? <h2 className="text-lg font-semibold text-ink">{accountTitle(data.account)}{!data.account.isActive && " · nonaktif"}</h2> : <Skeleton className="h-7 w-64" />}
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <SummaryCard label="Saldo Awal" value={data?.summary.openingBalance} loading={ledger.isLoading} />
                  <SummaryCard label="Total Debit" value={data?.summary.totalDebit} loading={ledger.isLoading} />
                  <SummaryCard label="Total Kredit" value={data?.summary.totalCredit} loading={ledger.isLoading} />
                  <SummaryCard label="Saldo Akhir" value={data?.summary.closingBalance} loading={ledger.isLoading} tone="highlight" />
                </div>
              </div>

              <section className="lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
                <DataTable
                  columns={columns}
                  data={rows}
                  isLoading={ledger.isLoading || (!data && !ledger.isError)}
                  errorMessage={ledger.isError ? errorMessage(ledger.error, "Gagal memuat buku besar.") : undefined}
                  showColumnSelector={false}
                  className="lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:gap-2"
                  tableContainerClassName="lg:min-h-0 lg:flex-1"
                  serverPagination={{
                    meta: data?.meta ?? { total: 0, page, limit, totalPages: 1 },
                    page,
                    limit,
                    onPageChange: setPage,
                    onLimitChange: (next) => {
                      setLimit(next);
                      setPage(1);
                    },
                    isLoading: ledger.isFetching,
                  }}
                />
              </section>
            </>
          )}
        </main>

        {detailId && (
          <TransactionDetailDialog
            id={detailId}
            onClose={() => setDetailId(null)}
            onEdit={(transaction) => {
              setDetailId(null);
              setEditing(transaction);
            }}
          />
        )}
        {editing && <TransactionDialog type={editing.type} transaction={editing} onClose={() => setEditing(null)} />}
      </SidebarInset>
    </SidebarProvider>
  );
}
