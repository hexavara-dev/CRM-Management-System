"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { CalendarDays, ChevronDown, CircleDollarSign, Diamond, Download, IdCard, ReceiptText } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import { PageHeader } from "@/components/PageHeader";
import { AppSidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { DataTable } from "@/components/ui/data-table";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useFinanceAccountList } from "@/hooks/use-finance-accounts";
import { type FinanceCashBankReport, type FinanceCashBankReportFilters, useFinanceCashBankReport } from "@/hooks/use-finance-cash-bank-report";
import { useFinanceExpenseCategoryList } from "@/hooks/use-finance-expense-categories";
import {
  type FinanceTransaction,
  type FinanceTransactionDetail,
  type FinanceTransactionList,
  type FinanceTransactionStatus,
  type FinanceTransactionType,
  useFinanceTransactionList,
} from "@/hooks/use-finance-transactions";
import { errorMessage } from "@/hooks/use-projects";
import api from "@/lib/api";
import { formatRupiah } from "@/lib/helper";
import { hasPermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { FILTER_BOX, FilterBar, FilterFace, SummaryCard, dateValue, downloadBlob, shortDate } from "../../components/report-ui";
import { ReferenceLink } from "../../transactions/components/reference-link";
import { StatusPill, TransactionDetailDialog } from "../../transactions/components/transaction-detail-dialog";
import { TransactionDialog } from "../../transactions/components/transaction-dialog";
import { SOURCE_LABEL, STATUS_LABEL, TYPE_CLASS, TYPE_LABEL, accountLabel, formatTrxDate } from "../../transactions/components/types";

const TITLE = "Laporan Kas & Bank";
const ALL = "all";
/** Batas baris detail transaksi pada export (50 halaman × 100 baris). */
const EXPORT_MAX_PAGES = 50;

type Preset = "7d" | "30d" | "month" | "year" | "custom";
const PRESETS: [Preset, string][] = [
  ["7d", "7 hari"],
  ["30d", "30 hari"],
  ["month", "Bulan ini"],
  ["year", "Tahun ini"],
  ["custom", "Custom"],
];

function presetRange(preset: Exclude<Preset, "custom">): { from: Date; to: Date } {
  const today = new Date();
  const day = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (preset === "7d") return { from: new Date(day.getFullYear(), day.getMonth(), day.getDate() - 6), to: day };
  if (preset === "30d") return { from: new Date(day.getFullYear(), day.getMonth(), day.getDate() - 29), to: day };
  if (preset === "month") return { from: new Date(day.getFullYear(), day.getMonth(), 1), to: new Date(day.getFullYear(), day.getMonth() + 1, 0) };
  return { from: new Date(day.getFullYear(), 0, 1), to: new Date(day.getFullYear(), 11, 31) };
}

const numericDate = (date: Date) => date.toLocaleDateString("id-ID", { day: "2-digit", month: "2-digit", year: "numeric" });
const money = (value: string) => formatRupiah(Number(value));

/** Ambil semua transaksi sesuai filter (per 100 baris) untuk export. */
async function fetchAllTransactions(params: Record<string, string>) {
  const rows: FinanceTransaction[] = [];
  for (let page = 1; page <= EXPORT_MAX_PAGES; page += 1) {
    const { data } = await api.get<FinanceTransactionList>("/api/cost/finance/transactions", { params: { ...params, page, limit: 100 } });
    rows.push(...data.data);
    if (page >= data.meta.totalPages) break;
  }
  return rows;
}

type ExportData = { report: FinanceCashBankReport; transactions: FinanceTransaction[]; period: string; filterNote: string };

const ACCOUNT_HEAD = ["Kode", "Nama", "Saldo Awal", "Total Masuk", "Total Keluar", "Saldo Akhir"];
const CATEGORY_HEAD = ["Kode", "Kategori", "Jumlah Transaksi", "Total"];
const DETAIL_HEAD = ["Tanggal", "No. Transaksi", "Rekening", "Jenis", "Kategori", "Referensi", "Jumlah", "Status"];
const detailRow = (row: FinanceTransaction) => [
  formatTrxDate(row.transactionDate),
  row.number,
  accountLabel(row),
  TYPE_LABEL[row.type],
  row.category?.name ?? "-",
  row.reference ? SOURCE_LABEL[row.reference.source] : "-",
  Number(row.amount),
  STATUS_LABEL[row.status],
];

async function exportExcel({ report, transactions, period, filterNote }: ExportData) {
  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  const header = (sheet: import("exceljs").Worksheet, values: string[]) => {
    const row = sheet.addRow(values);
    row.font = { bold: true, color: { argb: "FFFFFFFF" } };
    row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2D86B9" } };
  };
  const moneyCells = (row: import("exceljs").Row, columns: number[]) => {
    for (const column of columns) row.getCell(column).numFmt = "#,##0.00";
  };

  const summary = workbook.addWorksheet("Ringkasan");
  summary.addRow([TITLE]).font = { bold: true, size: 14 };
  summary.addRow(["Periode", period]);
  summary.addRow(["Filter", filterNote]);
  summary.addRow([]);
  for (const [label, value] of [
    ["Total Masuk", report.summary.totalIn],
    ["Total Keluar", report.summary.totalOut],
    ["Saldo Bersih", report.summary.net],
  ] as const) {
    moneyCells(summary.addRow([label, Number(value)]), [2]);
  }
  summary.getColumn(1).width = 18;
  summary.getColumn(2).width = 40;

  const accounts = workbook.addWorksheet("Saldo Per Rekening");
  header(accounts, ACCOUNT_HEAD);
  for (const row of report.accounts) {
    moneyCells(accounts.addRow([row.code, row.name, Number(row.openingBalance), Number(row.totalIn), Number(row.totalOut), Number(row.closingBalance)]), [3, 4, 5, 6]);
  }
  const total = report.accountTotals;
  const totalRow = accounts.addRow(["", "Total", Number(total.openingBalance), Number(total.totalIn), Number(total.totalOut), Number(total.closingBalance)]);
  totalRow.font = { bold: true };
  moneyCells(totalRow, [3, 4, 5, 6]);
  accounts.columns.forEach((column, index) => {
    column.width = index === 1 ? 32 : 18;
  });

  const categories = workbook.addWorksheet("Pengeluaran Per Kategori");
  header(categories, CATEGORY_HEAD);
  for (const row of report.categories) moneyCells(categories.addRow([row.code ?? "-", row.name, row.count, Number(row.total)]), [4]);
  categories.columns.forEach((column, index) => {
    column.width = index === 1 ? 32 : 18;
  });

  const detail = workbook.addWorksheet("Detail Transaksi");
  header(detail, DETAIL_HEAD);
  for (const row of transactions) moneyCells(detail.addRow(detailRow(row)), [7]);
  [14, 20, 32, 14, 24, 14, 18, 22].forEach((width, index) => {
    detail.getColumn(index + 1).width = width;
  });

  const buffer = await workbook.xlsx.writeBuffer();
  downloadBlob(new Blob([new Uint8Array(buffer as ArrayBuffer)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "laporan-kas-bank.xlsx");
}

async function exportPdf({ report, transactions, period, filterNote }: ExportData) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ orientation: "landscape" });
  const headStyles = { fillColor: [45, 134, 185] as [number, number, number] };
  const after = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

  doc.setFontSize(14);
  doc.text(TITLE, 14, 14);
  doc.setFontSize(9);
  doc.text(`Periode: ${period}`, 14, 20);
  doc.text(`Filter: ${filterNote}`, 14, 25);
  autoTable(doc, {
    startY: 29,
    head: [["Total Masuk", "Total Keluar", "Saldo Bersih"]],
    body: [[money(report.summary.totalIn), money(report.summary.totalOut), money(report.summary.net)]],
    headStyles,
  });

  const section = (title: string, head: string[], body: (string | number)[][], foot?: (string | number)[]) => {
    const y = after() + 10;
    doc.setFontSize(11);
    doc.text(title, 14, y);
    autoTable(doc, { startY: y + 3, head: [head], body, headStyles, ...(foot ? { foot: [foot], footStyles: { fillColor: [242, 244, 247], textColor: 20, fontStyle: "bold" } } : {}) });
  };
  const total = report.accountTotals;
  section(
    "Saldo Per Rekening",
    ACCOUNT_HEAD,
    report.accounts.map((row) => [row.code, row.name, money(row.openingBalance), money(row.totalIn), money(row.totalOut), money(row.closingBalance)]),
    ["", "Total", money(total.openingBalance), money(total.totalIn), money(total.totalOut), money(total.closingBalance)],
  );
  section(
    "Pengeluaran Per Kategori",
    CATEGORY_HEAD,
    report.categories.map((row) => [row.code ?? "-", row.name, row.count, money(row.total)]),
  );
  section(
    "Detail Transaksi",
    DETAIL_HEAD,
    transactions.map((row) => detailRow(row).map((cell, index) => (index === 6 ? formatRupiah(cell as number) : cell))),
  );
  doc.save("laporan-kas-bank.pdf");
}

/** Laporan arus kas seluruh rekening kas & bank: ringkasan, saldo per rekening, pengeluaran per kategori, dan detail transaksi. */
export default function FinanceCashBankReportPage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const canView = hasPermission(user, "cost.finance.view");
  const [preset, setPreset] = useState<Preset>("month");
  const [from, setFrom] = useState<Date>(() => presetRange("month").from);
  const [to, setTo] = useState<Date>(() => presetRange("month").to);
  const [accountId, setAccountId] = useState<string | undefined>();
  const [categoryId, setCategoryId] = useState<string | undefined>();
  const [type, setType] = useState<FinanceTransactionType | undefined>();
  const [status, setStatus] = useState<FinanceTransactionStatus | undefined>();
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [exporting, setExporting] = useState<"excel" | "pdf" | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [editing, setEditing] = useState<FinanceTransactionDetail | null>(null);

  const accounts = useFinanceAccountList({ page: 1, limit: 100 });
  const categories = useFinanceExpenseCategoryList({ page: 1, limit: 100 });
  const accountRows = accounts.data?.data ?? [];
  const categoryRows = categories.data?.data ?? [];
  const accountOptions = accountRows.map((account) => ({
    value: account.id,
    label: account.name,
    hint: [account.accountNumber || account.code, account.isActive ? null : "Nonaktif"].filter(Boolean).join(" · "),
  }));
  const categoryOptions = categoryRows.map((category) => ({ value: category.id, label: category.name, hint: category.code }));

  const reportFilters: FinanceCashBankReportFilters = {
    from: dateValue(from),
    to: dateValue(to),
    ...(accountId ? { accountId } : {}),
    ...(categoryId ? { categoryId } : {}),
    ...(type ? { type } : {}),
  };
  const report = useFinanceCashBankReport(reportFilters);
  const detailParams = { ...reportFilters, ...(status ? { status } : {}) };
  const transactions = useFinanceTransactionList({ ...detailParams, page, limit });

  const columns = useMemo<ColumnDef<FinanceTransaction>[]>(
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
      { id: "account", header: "Rekening", cell: ({ row }) => <div className="max-w-48 truncate" title={accountLabel(row.original)}>{accountLabel(row.original)}</div> },
      { id: "type", header: "Jenis", cell: ({ row }) => <span className={cn("font-medium", TYPE_CLASS[row.original.type])}>{TYPE_LABEL[row.original.type]}</span> },
      { id: "category", header: "Kategori", cell: ({ row }) => <div className="max-w-40 truncate">{row.original.category?.name ?? "-"}</div> },
      { id: "reference", header: "Referensi", cell: ({ row }) => <div className="max-w-56 truncate"><ReferenceLink row={row.original} /></div> },
      { id: "amount", header: "Jumlah", cell: ({ row }) => <span className="whitespace-nowrap tabular-nums">{money(row.original.amount)}</span> },
      { id: "status", header: "Status", cell: ({ row }) => <StatusPill status={row.original.status} /> },
    ],
    [],
  );

  useEffect(() => {
    if (!isLoading && user && !canView) router.replace("/cost");
  }, [canView, isLoading, router, user]);

  if (!canView) return null;
  const data = report.data;
  const reset = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setPage(1);
  };
  const choosePreset = (value: Preset) => {
    setPreset(value);
    if (value !== "custom") {
      const range = presetRange(value);
      setFrom(range.from);
      setTo(range.to);
    }
    setPage(1);
  };
  const chooseDate = (edge: "from" | "to") => (date: Date | undefined) => {
    if (!date) return;
    setPreset("custom");
    if (edge === "from") {
      setFrom(date);
      if (date > to) setTo(date);
    } else {
      setTo(date);
      if (date < from) setFrom(date);
    }
    setPage(1);
  };
  const handleExport = async (kind: "excel" | "pdf") => {
    if (!data) return;
    setExporting(kind);
    try {
      const params = Object.fromEntries(Object.entries(detailParams).filter(([, value]) => value)) as Record<string, string>;
      const exportData: ExportData = {
        report: data,
        transactions: await fetchAllTransactions(params),
        period: `${shortDate(from)} - ${shortDate(to)}`,
        filterNote: [
          `Rekening: ${accountRows.find((account) => account.id === accountId)?.name ?? "Semua"}`,
          `Kategori: ${categoryRows.find((category) => category.id === categoryId)?.name ?? "Semua"}`,
          `Jenis: ${type ? TYPE_LABEL[type] : "Semua"}`,
          `Status detail: ${status ? STATUS_LABEL[status] : "Semua"}`,
        ].join(" · "),
      };
      await (kind === "excel" ? exportExcel(exportData) : exportPdf(exportData));
      toast.success(`Laporan berhasil diekspor ke ${kind === "excel" ? "Excel" : "PDF"}.`);
    } catch (error) {
      toast.error(errorMessage(error, "Gagal mengekspor laporan."));
    } finally {
      setExporting(null);
    }
  };

  const exportButton = (kind: "excel" | "pdf", label: string) => (
    <Button type="button" size="action" variant="outline" className="border-primary text-primary hover:bg-primary-surface hover:text-primary" disabled={!data || exporting !== null} onClick={() => handleExport(kind)}>
      <Download className="size-4" />
      {exporting === kind ? "Mengekspor..." : label}
    </Button>
  );
  const dateBox = (edge: "from" | "to", label: string, value: Date) => (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className={cn(FILTER_BOX, "flex cursor-pointer items-center lg:min-w-0 lg:flex-1")}>
          <FilterFace icon={CalendarDays} label={label}>
            {numericDate(value)}
          </FilterFace>
          <ChevronDown className="size-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar mode="single" selected={value} defaultMonth={value} onSelect={chooseDate(edge)} />
      </PopoverContent>
    </Popover>
  );
  const reportError = report.isError ? errorMessage(report.error, "Gagal memuat laporan.") : null;

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0 min-w-0">
        <PageHeader
          title={TITLE}
          breadcrumbs={["Finance", TITLE]}
          actions={
            <div className="flex gap-2">
              {exportButton("excel", "Excel")}
              {exportButton("pdf", "Pdf")}
            </div>
          }
        />
        <main className="space-y-4 p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <SummaryCard label="Total Masuk" value={data?.summary.totalIn} tone="success" loading={report.isLoading} />
            <SummaryCard label="Total Keluar" value={data?.summary.totalOut} tone="danger" loading={report.isLoading} />
            <SummaryCard label="Saldo Bersih" value={data?.summary.net} tone="info" loading={report.isLoading} />
          </div>

          <FilterBar>
            <Select value={preset} onValueChange={(value) => choosePreset(value as Preset)}>
              <SelectTrigger className={cn(FILTER_BOX, "lg:min-w-0 lg:flex-1")} aria-label="Periode">
                <FilterFace icon={CalendarDays} label="Periode">
                  <SelectValue />
                </FilterFace>
              </SelectTrigger>
              <SelectContent position="popper">
                {PRESETS.map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {dateBox("from", "Tgl Mulai", from)}
            {dateBox("to", "Tgl Akhir", to)}
            <SearchableSelect
              value={accountId}
              onChange={reset(setAccountId)}
              label="Rekening"
              placeholder="Semua"
              options={accountOptions}
              loading={accounts.isLoading}
              icon={IdCard}
              className="lg:min-w-0 lg:flex-1"
              triggerClassName={FILTER_BOX}
              searchPlaceholder="Cari rekening..."
            />
            <SearchableSelect
              value={categoryId}
              onChange={reset(setCategoryId)}
              label="Kategori"
              placeholder="Semua"
              options={categoryOptions}
              loading={categories.isLoading}
              icon={ReceiptText}
              className="lg:min-w-0 lg:flex-1"
              triggerClassName={FILTER_BOX}
              searchPlaceholder="Cari kategori..."
            />
            <Select value={type ?? ALL} onValueChange={(value) => reset(setType)(value === ALL ? undefined : (value as FinanceTransactionType))}>
              <SelectTrigger className={cn(FILTER_BOX, "lg:min-w-0 lg:flex-1")} aria-label="Jenis transaksi">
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
              <SelectTrigger className={cn(FILTER_BOX, "lg:min-w-0 lg:flex-1")} aria-label="Status transaksi">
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
          </FilterBar>
          <p className="-mt-2 text-xs text-ink-muted italic">Angka rekap hanya menghitung transaksi yang sudah dikonfirmasi. Filter Status hanya berlaku untuk Detail Transaksi.</p>

          <section className="space-y-3 rounded-xl border border-neutral-border bg-white p-4">
            <h2 className="text-base font-semibold text-ink">Saldo Per Rekening</h2>
            <div className="overflow-hidden rounded-lg border border-neutral-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    {ACCOUNT_HEAD.map((label, index) => (
                      <TableHead key={label} className={cn(index >= 2 && "text-right")}>
                        {label}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.isLoading ? (
                    <LoadingRows columns={ACCOUNT_HEAD.length} />
                  ) : reportError ? (
                    <MessageRow columns={ACCOUNT_HEAD.length} text={reportError} danger />
                  ) : !data?.accounts.length ? (
                    <MessageRow columns={ACCOUNT_HEAD.length} text="Belum ada rekening kas & bank." />
                  ) : (
                    <>
                      {data.accounts.map((row) => (
                        <TableRow key={row.id}>
                          <TableCell className="tabular-nums">{row.code}</TableCell>
                          <TableCell>
                            {row.name}
                            {!row.isActive && <span className="ml-1 text-xs text-ink-muted">(nonaktif)</span>}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">{money(row.openingBalance)}</TableCell>
                          <TableCell className="text-right font-medium text-success tabular-nums">{money(row.totalIn)}</TableCell>
                          <TableCell className="text-right font-medium text-danger tabular-nums">{money(row.totalOut)}</TableCell>
                          <TableCell className="text-right font-semibold text-primary tabular-nums">{money(row.closingBalance)}</TableCell>
                        </TableRow>
                      ))}
                      <TableRow className="bg-neutral-surface font-semibold">
                        <TableCell />
                        <TableCell>Total</TableCell>
                        <TableCell className="text-right tabular-nums">{money(data.accountTotals.openingBalance)}</TableCell>
                        <TableCell className="text-right text-success tabular-nums">{money(data.accountTotals.totalIn)}</TableCell>
                        <TableCell className="text-right text-danger tabular-nums">{money(data.accountTotals.totalOut)}</TableCell>
                        <TableCell className="text-right text-primary tabular-nums">{money(data.accountTotals.closingBalance)}</TableCell>
                      </TableRow>
                    </>
                  )}
                </TableBody>
              </Table>
            </div>
          </section>

          <section className="space-y-3 rounded-xl border border-neutral-border bg-white p-4">
            <h2 className="text-base font-semibold text-ink">Pengeluaran Per Kategori</h2>
            <div className="overflow-hidden rounded-lg border border-neutral-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    {CATEGORY_HEAD.map((label, index) => (
                      <TableHead key={label} className={cn(index >= 2 && "text-right")}>
                        {label}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.isLoading ? (
                    <LoadingRows columns={CATEGORY_HEAD.length} />
                  ) : reportError ? (
                    <MessageRow columns={CATEGORY_HEAD.length} text={reportError} danger />
                  ) : !data?.categories.length ? (
                    <MessageRow columns={CATEGORY_HEAD.length} text="Belum ada pengeluaran pada periode ini." />
                  ) : (
                    data.categories.map((row) => (
                      <TableRow key={row.id ?? "none"}>
                        <TableCell className="tabular-nums">{row.code ?? "-"}</TableCell>
                        <TableCell>{row.name}</TableCell>
                        <TableCell className="text-right tabular-nums">{row.count}</TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">{money(row.total)}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </section>

          <section className="space-y-3 rounded-xl border border-neutral-border bg-white p-4">
            <h2 className="text-base font-semibold text-ink">Detail Transaksi</h2>
            <DataTable
              columns={columns}
              data={transactions.data?.data ?? []}
              isLoading={transactions.isLoading}
              errorMessage={transactions.isError ? errorMessage(transactions.error, "Gagal memuat transaksi.") : undefined}
              showColumnSelector={false}
              serverPagination={{
                meta: transactions.data?.meta ?? { total: 0, page, limit, totalPages: 1 },
                page,
                limit,
                onPageChange: setPage,
                onLimitChange: (next) => {
                  setLimit(next);
                  setPage(1);
                },
                isLoading: transactions.isFetching,
              }}
            />
          </section>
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

function LoadingRows({ columns }: { columns: number }) {
  return Array.from({ length: 3 }, (_, index) => (
    <TableRow key={index}>
      <TableCell colSpan={columns}>
        <Skeleton className="h-6 w-full" />
      </TableCell>
    </TableRow>
  ));
}

function MessageRow({ columns, text, danger }: { columns: number; text: string; danger?: boolean }) {
  return (
    <TableRow>
      <TableCell colSpan={columns} className={cn("h-20 text-center text-sm", danger ? "text-danger" : "text-ink-muted")}>
        {text}
      </TableCell>
    </TableRow>
  );
}
