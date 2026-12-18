"use client";

import { isAxiosError } from "axios";
import { BanknoteArrowDown, BanknoteArrowUp, Clock, FileSignature, Gauge, Layers, ListTree, PiggyBank, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { PageHeader } from "@/components/PageHeader";
import { getBreadcrumbTrail } from "@/components/PageHeading";
import { AppSidebar } from "@/components/Sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCostReport } from "@/hooks/use-cost-report";
import { errorMessage } from "@/hooks/use-projects";
import { formatRupiah } from "@/lib/helper";
import { hasPermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { ItemDetailDialog } from "./components/item-detail-dialog";
import { formatPercent, UsageBar } from "./components/report-parts";

const rupiah = (value: string) => formatRupiah(Number(value));

function SummaryCard({ icon: Icon, label, value, note, tone = "blue" }: { icon: LucideIcon; label: string; value: string; note?: string; tone?: "blue" | "green" | "red" | "orange" | "gray" }) {
  const toneClass = {
    blue: "bg-primary-surface text-primary",
    green: "bg-success-bg text-success",
    red: "bg-danger-bg text-danger",
    orange: "bg-[#FEF0E6] text-[#DC6803]",
    gray: "bg-neutral-focus text-ink-secondary",
  }[tone];
  return (
    <div className="flex items-center gap-3 rounded-xl border border-neutral-border bg-white p-4">
      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", toneClass)}>
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-ink-muted">{label}</p>
        <p className={cn("truncate text-base font-semibold tabular-nums", tone === "red" ? "text-danger" : "text-ink")}>{value}</p>
        {note && <p className="truncate text-xs text-ink-muted">{note}</p>}
      </div>
    </div>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => (
  <div className="rounded-xl border border-dashed border-neutral-border py-12 text-center text-sm text-ink-muted">{children}</div>
);

/** Cost report proyek: RAB/RAP (batas biaya) vs biaya aktual per kategori CBS dan per pekerjaan WBS. */
export default function CostReportPage() {
  const { id } = useParams<{ id: string }>();
  const trail = getBreadcrumbTrail(usePathname());
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const canView = hasPermission(user, "cost.report.view");
  const { data, isLoading: loading, isError, error, refetch } = useCostReport(id);
  const [tab, setTab] = useState("category");
  const [detailId, setDetailId] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && user && !canView) router.replace(`/cost/projects/${id}`);
  }, [canView, id, isLoading, router, user]);

  if (!canView) return null;
  const notFound = isAxiosError(error) && error.response?.status === 404;
  const summary = data?.summary;
  const progress = Number(summary?.progress ?? 0);
  const isRab = data?.project.budgetType === "RAB";
  const L = isRab ? "RAB" : "RAP";
  const margin = `${Number(data?.project.marginPercent ?? 0).toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`;

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <PageHeader title="Cost Report" breadcrumbs={[...trail, data?.project.name ?? "Detail", "Cost Report"]} />
        <div className="space-y-4 p-4">

          {loading ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3, 4, 5, 6, 7].map((item) => (
                  <Skeleton key={item} className="h-20 rounded-xl" />
                ))}
              </div>
              <Skeleton className="h-24 rounded-xl" />
              <Skeleton className="h-64 rounded-xl" />
            </div>
          ) : isError || !data || !summary ? (
            <div className="rounded-xl border border-dashed border-neutral-border bg-white py-16 text-center text-sm text-ink-muted">
              {notFound ? "Proyek tidak ditemukan atau Anda tidak ditugaskan ke proyek ini." : errorMessage(error, "Gagal memuat cost report.")}
              {!notFound && (
                <button type="button" className="ml-1 cursor-pointer font-medium text-danger underline" onClick={() => refetch()}>
                  Coba lagi
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <SummaryCard
                  icon={FileSignature}
                  label="Nilai kontrak"
                  value={rupiah(summary.contractValue)}
                  note={Number(summary.adendum) > 0 ? `Budget ${rupiah(summary.budget)} + adendum ${rupiah(summary.adendum)}` : "Budget proyek"}
                  tone="green"
                />
                <SummaryCard icon={BanknoteArrowUp} label="Cost In" value={rupiah(summary.costIn)} note="Pemasukan dari pemberi kerja" tone="green" />
                <SummaryCard
                  icon={Wallet}
                  label={`Total ${L}`}
                  value={rupiah(summary.rab)}
                  note={isRab ? `Batas biaya ${rupiah(summary.limit)} (margin ${margin})` : "Batas biaya aktual"}
                />
                <SummaryCard icon={BanknoteArrowDown} label="Biaya aktual" value={rupiah(summary.actual)} note="Pengeluaran disetujui" tone={summary.overBudget ? "red" : "orange"} />
                <SummaryCard
                  icon={PiggyBank}
                  label="Sisa batas biaya"
                  value={rupiah(summary.remaining)}
                  note={summary.overBudget ? "Melebihi batas biaya" : "Batas biaya − biaya aktual"}
                  tone={summary.overBudget ? "red" : "green"}
                />
                <SummaryCard icon={Clock} label="Menunggu persetujuan" value={rupiah(summary.pending)} note="Belum dihitung sebagai aktual" tone="gray" />
                <SummaryCard icon={Gauge} label="Pemakaian anggaran" value={formatPercent(summary.usage)} tone={summary.overBudget ? "red" : "blue"} />
                <SummaryCard icon={Layers} label="Progres fisik" value={formatPercent(summary.progress)} tone="gray" />
              </div>

              <section className="space-y-3 rounded-xl border border-neutral-border bg-white p-4 sm:p-5">
                <div>
                  <h2 className="text-base font-semibold text-ink">Pemakaian anggaran</h2>
                  <p className="text-sm text-ink-muted">Biaya aktual dibanding batas biaya{isRab ? ` (RAB setelah margin ${margin})` : " (total RAP)"}. Garis hitam menandai progres fisik; pemakaian jauh di atasnya berarti biaya mendahului pekerjaan.</p>
                </div>
                <UsageBar usage={summary.usage} overBudget={summary.overBudget} marker={progress} />
                <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-ink-muted">
                  <span>
                    Aktual <b className="text-ink tabular-nums">{rupiah(summary.actual)}</b>
                  </span>
                  <span>
                    {L} <b className="text-ink tabular-nums">{rupiah(summary.rab)}</b>
                  </span>
                  {isRab && (
                    <span>
                      Batas biaya <b className="text-ink tabular-nums">{rupiah(summary.limit)}</b>
                    </span>
                  )}
                  <span>
                    Progres fisik <b className="text-ink tabular-nums">{formatPercent(summary.progress)}</b>
                  </span>
                </div>
              </section>

              <section className="space-y-4 rounded-xl border border-neutral-border bg-white p-4 sm:p-5">
                {data.items.length === 0 ? (
                  <Empty>
                    Belum ada pekerjaan dan {L}.{" "}
                    {hasPermission(user, "cost.planning.view") && (
                      <>
                        <Link href={`/cost/projects/${id}/wbs`} className="font-medium text-primary hover:underline">
                          Susun WBS & {L}
                        </Link>{" "}
                        terlebih dahulu.
                      </>
                    )}
                  </Empty>
                ) : (
                  <Tabs value={tab} onValueChange={setTab} className="space-y-4">
                    <TabsList>
                      <TabsTrigger value="category">
                        <Layers className="size-4" />
                        Per Kategori CBS
                      </TabsTrigger>
                      <TabsTrigger value="wbs">
                        <ListTree className="size-4" />
                        Per Pekerjaan WBS
                      </TabsTrigger>
                    </TabsList>

                    <TabsContent value="category">
                      {data.categories.length === 0 ? (
                        <Empty>Belum ada kategori CBS di proyek ini.</Empty>
                      ) : (
                        <div className="overflow-x-auto rounded-xl border border-neutral-border">
                          <Table className="min-w-[760px]">
                            <TableHeader>
                              <TableRow className="bg-neutral-surface">
                                <TableHead>Kategori</TableHead>
                                <TableHead className="text-right">{L}</TableHead>
                                {isRab && <TableHead className="text-right">Batas biaya</TableHead>}
                                <TableHead className="text-right">Aktual</TableHead>
                                <TableHead className="text-right">Menunggu</TableHead>
                                <TableHead className="text-right">Sisa</TableHead>
                                <TableHead className="w-48">Pemakaian</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {data.categories.map((row) => (
                                <TableRow key={row.id}>
                                  <TableCell className="font-medium">{row.name}</TableCell>
                                  <TableCell className="text-right whitespace-nowrap tabular-nums">{rupiah(row.rab)}</TableCell>
                                  {isRab && <TableCell className="text-right whitespace-nowrap tabular-nums">{rupiah(row.limit)}</TableCell>}
                                  <TableCell className="text-right whitespace-nowrap tabular-nums">{rupiah(row.actual)}</TableCell>
                                  <TableCell className="text-right whitespace-nowrap text-ink-muted tabular-nums">{rupiah(row.pending)}</TableCell>
                                  <TableCell className={cn("text-right whitespace-nowrap tabular-nums", row.overBudget && "text-danger")}>{rupiah(row.remaining)}</TableCell>
                                  <TableCell>
                                    <UsageBar usage={row.usage} overBudget={row.overBudget} />
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      )}
                    </TabsContent>

                    <TabsContent value="wbs" className="space-y-2">
                      <p className="text-xs text-ink-muted">Klik pekerjaan paling bawah untuk melihat rincian kategori dan pengeluarannya.</p>
                      <div className="overflow-x-auto rounded-xl border border-neutral-border">
                        <Table className="min-w-[900px]">
                          <TableHeader>
                            <TableRow className="bg-neutral-surface">
                              <TableHead className="w-16">Kode</TableHead>
                              <TableHead className="min-w-48">Pekerjaan</TableHead>
                              <TableHead className="text-right">{L}</TableHead>
                              {isRab && <TableHead className="text-right">Batas biaya</TableHead>}
                              <TableHead className="text-right">Aktual</TableHead>
                              <TableHead className="text-right">Sisa</TableHead>
                              <TableHead className="w-44">Pemakaian</TableHead>
                              <TableHead className="text-right">Progres Fisik</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {data.items.map((item) => (
                              <TableRow
                                key={item.id}
                                className={cn(item.isLeaf ? "cursor-pointer hover:bg-[#F5FAFE]" : "bg-[#FAFAFB] font-semibold")}
                                onClick={item.isLeaf ? () => setDetailId(item.id) : undefined}
                                onKeyDown={item.isLeaf ? (event) => (event.key === "Enter" || event.key === " ") && setDetailId(item.id) : undefined}
                                tabIndex={item.isLeaf ? 0 : undefined}
                                aria-label={item.isLeaf ? `Detail biaya ${item.code} ${item.description}` : undefined}
                              >
                                <TableCell className="text-ink-secondary tabular-nums">{item.code}</TableCell>
                                <TableCell className="break-words" style={{ paddingLeft: `${(item.level - 1) * 16 + 8}px` }}>
                                  {item.description}
                                </TableCell>
                                <TableCell className="text-right whitespace-nowrap tabular-nums">{rupiah(item.rab)}</TableCell>
                                {isRab && <TableCell className="text-right whitespace-nowrap tabular-nums">{rupiah(item.limit)}</TableCell>}
                                <TableCell className="text-right whitespace-nowrap tabular-nums">{rupiah(item.actual)}</TableCell>
                                <TableCell className={cn("text-right whitespace-nowrap tabular-nums", item.overBudget && "text-danger")}>{rupiah(item.remaining)}</TableCell>
                                <TableCell>
                                  <UsageBar usage={item.usage} overBudget={item.overBudget} />
                                </TableCell>
                                <TableCell className="text-right tabular-nums">{formatPercent(item.progress)}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </TabsContent>
                  </Tabs>
                )}
              </section>
            </>
          )}
        </div>
        {detailId && <ItemDetailDialog projectId={id} wbsItemId={detailId} onClose={() => setDetailId(null)} />}
      </SidebarInset>
    </SidebarProvider>
  );
}
