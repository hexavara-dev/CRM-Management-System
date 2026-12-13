"use client";

import { CalendarDays, ChevronDown, ChevronRight, Download, IdCard, Search, SlidersHorizontal, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useState } from "react";
import type { DateRange } from "react-day-picker";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import { PageHeader } from "@/components/PageHeader";
import { AppSidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useFinanceAccountList } from "@/hooks/use-finance-accounts";
import { type FinanceProfitLossReport, useFinanceProfitLossReport } from "@/hooks/use-finance-profit-loss-report";
import { errorMessage } from "@/hooks/use-projects";
import { hasPermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { FILTER_BOX, FilterBar, FilterFace, SummaryCard, dateValue, downloadBlob, shortDate } from "../../components/report-ui";

const TITLE = "Laporan Laba Rugi";
const COLUMNS = 3;

/** Bulan berjalan sebagai periode bawaan. */
function defaultRange(): { from: Date; to: Date } {
  const today = new Date();
  return { from: new Date(today.getFullYear(), today.getMonth(), 1), to: new Date(today.getFullYear(), today.getMonth() + 1, 0) };
}
const rangeLabel = (range: DateRange | undefined) => (range?.from ? `${shortDate(range.from)} - ${shortDate(range.to ?? range.from)}` : "Pilih periode");

const NUMBER = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
const PERCENT = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** Nominal tanpa "Rp"; pengeluaran dan nilai negatif ditulis dalam kurung (gaya laporan keuangan). */
const amount = (value: string | number, negative = false) => {
  const number = Number(value);
  const text = NUMBER.format(Math.abs(number));
  return negative || number < 0 ? `(${text})` : text;
};
const percent = (value: number) => `${PERCENT.format(value)}%`;
const rupiah = (value: string) => `Rp ${NUMBER.format(Number(value))}`;

type Group = "income" | "expense";
type Line = { key: string; name: string; total: string; percent: number };

/** Baris rincian yang tampil (setelah pencarian nama). */
function linesOf(report: FinanceProfitLossReport, search: string): Record<Group, Line[]> {
  const match = (name: string) => !search || name.toLowerCase().includes(search.toLowerCase());
  return {
    income: report.income.filter((row) => match(row.name)).map((row) => ({ key: row.key, name: row.name, total: row.total, percent: row.percent })),
    expense: report.expense.filter((row) => match(row.name)).map((row) => ({ key: row.categoryId ?? "none", name: row.name, total: row.total, percent: row.percent })),
  };
}

async function exportExcel(report: FinanceProfitLossReport, period: string, filterNote: string) {
  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Laba Rugi");
  sheet.views = [{ showGridLines: false }];
  sheet.addRow([TITLE]).font = { bold: true, size: 14 };
  sheet.addRow(["Periode", period]);
  sheet.addRow(["Filter", filterNote]);
  sheet.addRow([]);
  const { summary } = report;
  for (const [label, value, note] of [
    ["Total Pemasukan", summary.income.total, `${summary.income.count} transaksi`],
    ["Total Pengeluaran", summary.expense.total, `${summary.expense.count} transaksi`],
    ["Laba Bersih", summary.net, `Margin ${percent(summary.margin)}`],
    ["Total Penjualan (Sales Order)", summary.salesOrder.total, `${summary.salesOrder.count} deal`],
  ] as const) {
    const row = sheet.addRow([label, Number(value), note]);
    row.getCell(2).numFmt = "#,##0;(#,##0)";
  }
  sheet.addRow([]);
  const header = sheet.addRow(["Kategori", "Nominal (Rp)", "% dari Penjualan"]);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2D86B9" } };
  const add = (label: string, value: number, share: number, bold = false) => {
    const row = sheet.addRow([label, value, share / 100]);
    row.getCell(2).numFmt = "#,##0;(#,##0)";
    row.getCell(3).numFmt = "0.0%";
    if (bold) row.font = { bold: true };
  };
  add("Pemasukan", Number(summary.income.total), summary.incomePercent, true);
  for (const row of report.income) add(`   ${row.name}`, Number(row.total), row.percent);
  add("Pengeluaran", -Number(summary.expense.total), summary.expensePercent, true);
  for (const row of report.expense) add(`   ${row.name}`, -Number(row.total), row.percent);
  add("Laba Bersih", Number(summary.net), summary.netPercent, true);
  sheet.getColumn(1).width = 36;
  sheet.getColumn(2).width = 22;
  sheet.getColumn(3).width = 20;
  const buffer = await workbook.xlsx.writeBuffer();
  downloadBlob(new Blob([new Uint8Array(buffer as ArrayBuffer)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "laporan-laba-rugi.xlsx");
}

/** Laporan laba rugi basis kas: pemasukan (pembayaran deal + pemasukan lain) dikurangi pengeluaran per kategori. */
export default function FinanceProfitLossPage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const canView = hasPermission(user, "cost.finance.view");
  const [range, setRange] = useState<DateRange | undefined>(defaultRange);
  const [salesId, setSalesId] = useState<string | undefined>();
  const [customerId, setCustomerId] = useState<string | undefined>();
  const [accountId, setAccountId] = useState<string | undefined>();
  const [search, setSearch] = useState("");
  const [collapsed, setCollapsed] = useState<Record<Group, boolean>>({ income: false, expense: false });
  const [exporting, setExporting] = useState(false);

  const accounts = useFinanceAccountList({ page: 1, limit: 100 });
  const accountRows = accounts.data?.data ?? [];
  const from = range?.from ?? defaultRange().from;
  const to = range?.to ?? from;
  const report = useFinanceProfitLossReport({
    from: dateValue(from),
    to: dateValue(to),
    ...(salesId ? { salesId } : {}),
    ...(customerId ? { customerId } : {}),
    ...(accountId ? { accountId } : {}),
  });

  useEffect(() => {
    if (!isLoading && user && !canView) router.replace("/cost");
  }, [canView, isLoading, router, user]);

  if (!canView) return null;
  const data = report.data;
  const summary = data?.summary;
  const options = data?.options;
  const lines = data ? linesOf(data, search.trim()) : null;

  const handleExport = async () => {
    if (!data) return;
    setExporting(true);
    try {
      const note = [
        `Sales: ${options?.sales.find((item) => item.id === salesId)?.name ?? "Semua"}`,
        `Customer: ${options?.customers.find((item) => item.id === customerId)?.name ?? "Semua"}`,
        `Rekening: ${accountRows.find((item) => item.id === accountId)?.name ?? "Semua"}`,
      ].join(" · ");
      await exportExcel(data, rangeLabel(range), note);
      toast.success("Laporan laba rugi berhasil diekspor ke Excel.");
    } catch (error) {
      toast.error(errorMessage(error, "Gagal mengekspor laporan."));
    } finally {
      setExporting(false);
    }
  };

  const groupRow = (group: Group, label: string, total: string, share: number) => {
    const negative = group === "expense";
    return (
      <TableRow className={cn("font-semibold", negative ? "bg-danger-bg hover:bg-danger-bg" : "bg-success-bg hover:bg-success-bg")}>
        <TableCell>
          <button
            type="button"
            className="flex cursor-pointer items-center gap-2"
            aria-expanded={!collapsed[group]}
            onClick={() => setCollapsed((current) => ({ ...current, [group]: !current[group] }))}
          >
            {collapsed[group] ? <ChevronRight className="size-4" /> : <ChevronDown className="size-4" />}
            {label}
          </button>
        </TableCell>
        <TableCell className={cn("text-right tabular-nums", negative && Number(total) && "text-danger")}>{amount(total, negative && Number(total) !== 0)}</TableCell>
        <TableCell className={cn("text-right tabular-nums", negative && share && "text-danger")}>{percent(share)}</TableCell>
      </TableRow>
    );
  };
  const detailRows = (group: Group, rows: Line[], empty: string) =>
    collapsed[group] ? null : rows.length === 0 ? (
      <TableRow>
        <TableCell colSpan={COLUMNS} className="py-3 pl-12 text-sm text-ink-muted">
          {empty}
        </TableCell>
      </TableRow>
    ) : (
      rows.map((row) => (
        <TableRow key={`${group}-${row.key}`}>
          <TableCell className="pl-12">
            <span className="mr-2 text-ink-subtle">•</span>
            <span className="text-primary">{row.name}</span>
          </TableCell>
          <TableCell className="text-right tabular-nums">{amount(row.total, group === "expense" && Number(row.total) !== 0)}</TableCell>
          <TableCell className="text-right tabular-nums">{percent(row.percent)}</TableCell>
        </TableRow>
      ))
    );

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0 min-w-0">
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
        <main className="space-y-4 p-4">
          <FilterBar>
            <Popover>
              <PopoverTrigger asChild>
                <button type="button" className={cn(FILTER_BOX, "flex cursor-pointer items-center lg:w-64 lg:shrink-0")}>
                  <FilterFace icon={CalendarDays} label="Periode">
                    {rangeLabel(range)}
                  </FilterFace>
                  <ChevronDown className="size-4 shrink-0 opacity-50" />
                </button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-auto p-0">
                <Calendar mode="range" numberOfMonths={2} selected={range} onSelect={setRange} />
              </PopoverContent>
            </Popover>
            <SearchableSelect
              value={salesId}
              onChange={setSalesId}
              label="Sales"
              placeholder="Semua"
              options={(options?.sales ?? []).map((item) => ({ value: item.id, label: item.name }))}
              loading={report.isLoading}
              icon={IdCard}
              className="lg:w-52 lg:shrink-0"
              triggerClassName={FILTER_BOX}
              searchPlaceholder="Cari sales..."
            />
            <SearchableSelect
              value={customerId}
              onChange={setCustomerId}
              label="Customer"
              placeholder="Semua"
              options={(options?.customers ?? []).map((item) => ({ value: item.id, label: item.name }))}
              loading={report.isLoading}
              icon={UserRound}
              className="lg:w-56 lg:shrink-0"
              triggerClassName={FILTER_BOX}
              searchPlaceholder="Cari customer..."
            />
            <div className="relative min-w-0 lg:flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari"
                aria-label="Cari kategori pada rincian"
                className="h-full min-h-11 rounded-lg border-neutral-border bg-white pl-9"
              />
            </div>
            <Popover>
              <PopoverTrigger asChild>
                <Button type="button" variant="outline" className="relative h-auto min-h-11 shrink-0 rounded-lg bg-white px-3" aria-label="Filter lanjutan">
                  <SlidersHorizontal className="size-4" />
                  {accountId && <span className="absolute top-2 right-2 size-1.5 rounded-full bg-primary" aria-hidden="true" />}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-72 space-y-2 p-3">
                <p className="text-sm font-medium text-ink">Filter lanjutan</p>
                <SearchableSelect
                  value={accountId}
                  onChange={setAccountId}
                  label="Rekening"
                  placeholder="Semua"
                  options={accountRows.map((account) => ({ value: account.id, label: account.name, hint: account.accountNumber || account.code }))}
                  loading={accounts.isLoading}
                  icon={IdCard}
                  triggerClassName={FILTER_BOX}
                  searchPlaceholder="Cari rekening..."
                />
                <p className="text-xs text-ink-muted">Rekening membatasi Pemasukan Lain dan Pengeluaran.</p>
              </PopoverContent>
            </Popover>
          </FilterBar>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <SummaryCard label="Total Pemasukan" value={summary?.income.total} note={`${summary?.income.count ?? 0} Transaksi`} tone="success" loading={report.isLoading} />
            <SummaryCard label="Total Pengeluaran" value={summary?.expense.total} note={`${summary?.expense.count ?? 0} Transaksi`} tone="danger" loading={report.isLoading} />
            <SummaryCard label="Laba Bersih" value={summary?.net} note={`Margin ${percent(summary?.margin ?? 0)}`} tone="info" loading={report.isLoading} />
            <SummaryCard label="Total Penjualan (Sales Order)" value={summary?.salesOrder.total} note={`${summary?.salesOrder.count ?? 0} Sales Order`} tone="info" loading={report.isLoading} />
          </div>
          <p className="-mt-2 text-xs text-ink-muted italic">
            Basis kas: Penjualan = pembayaran deal yang sudah lunas; Pemasukan Lain & Pengeluaran = transaksi kas & bank yang dikonfirmasi. Jangan mencatat ulang pembayaran deal sebagai
            Penerimaan manual agar tidak terhitung dua kali.
          </p>

          <section className="space-y-3 rounded-xl border border-neutral-border bg-white p-4">
            <h2 className="text-base font-semibold text-ink">Rincian Laporan Laba Rugi</h2>
            <div className="overflow-hidden rounded-lg border border-neutral-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs tracking-wide uppercase">Kategori</TableHead>
                    <TableHead className="text-right text-xs tracking-wide uppercase">Nominal (Rp)</TableHead>
                    <TableHead className="w-48 text-right text-xs tracking-wide uppercase">% dari Penjualan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.isLoading ? (
                    Array.from({ length: 5 }, (_, index) => (
                      <TableRow key={index}>
                        <TableCell colSpan={COLUMNS}>
                          <Skeleton className="h-6 w-full" />
                        </TableCell>
                      </TableRow>
                    ))
                  ) : report.isError || !data || !summary || !lines ? (
                    <TableRow>
                      <TableCell colSpan={COLUMNS} className="h-20 text-center text-sm text-danger">
                        {errorMessage(report.error, "Gagal memuat laporan.")}
                      </TableCell>
                    </TableRow>
                  ) : (
                    <Fragment>
                      {groupRow("income", "Pemasukan", summary.income.total, summary.incomePercent)}
                      {detailRows("income", lines.income, "Tidak ada kategori yang cocok.")}
                      {groupRow("expense", "Pengeluaran", summary.expense.total, summary.expensePercent)}
                      {detailRows("expense", lines.expense, search.trim() ? "Tidak ada kategori yang cocok." : "Belum ada pengeluaran pada periode ini.")}
                      <TableRow className="bg-primary-surface font-semibold hover:bg-primary-surface">
                        <TableCell className="pl-10">Laba Bersih</TableCell>
                        <TableCell className={cn("text-right tabular-nums", Number(summary.net) < 0 && "text-danger")}>{amount(summary.net)}</TableCell>
                        <TableCell className={cn("text-right tabular-nums", summary.netPercent < 0 && "text-danger")}>{percent(summary.netPercent)}</TableCell>
                      </TableRow>
                    </Fragment>
                  )}
                </TableBody>
              </Table>
            </div>
            {summary && <p className="text-xs text-ink-muted">Total Penjualan (Sales Order) sebagai pembagi persentase: {rupiah(summary.salesOrder.total)}.</p>}
          </section>
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
