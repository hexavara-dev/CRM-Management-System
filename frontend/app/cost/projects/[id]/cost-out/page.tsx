"use client";

import { isAxiosError } from "axios";
import { CheckCircle2, Clock, Plus, Receipt, Wallet, type LucideIcon } from "lucide-react";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { PageHeader } from "@/components/PageHeader";
import { getBreadcrumbTrail } from "@/components/PageHeading";
import { AppSidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { COST_OUT_STATUS_LABEL, type CostOutStatus, useCostOuts } from "@/hooks/use-cost-out";
import { errorMessage } from "@/hooks/use-projects";
import { formatRupiah } from "@/lib/helper";
import { hasPermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { CostOutDetailDialog } from "./components/cost-out-detail-dialog";
import { CostOutDialog } from "./components/cost-out-dialog";
import { CostOutStatusBadge } from "./components/cost-out-status";

function SummaryCard({ icon: Icon, label, value, note, tone = "blue" }: { icon: LucideIcon; label: string; value: string; note?: string; tone?: "blue" | "green" | "amber" | "red" }) {
  const toneClass = { blue: "bg-primary-surface text-primary", green: "bg-success-bg text-success", amber: "bg-warning-bg text-warning", red: "bg-danger-bg text-danger" }[tone];
  return (
    <div className="flex items-center gap-3 rounded-xl border border-neutral-border bg-white p-4">
      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", toneClass)}>
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-ink-muted">{label}</p>
        <p className={cn("truncate text-lg font-semibold tabular-nums", tone === "red" ? "text-danger" : "text-ink")}>{value}</p>
        {note && <p className="text-xs text-ink-muted">{note}</p>}
      </div>
    </div>
  );
}

const STATUS_FILTERS: (CostOutStatus | undefined)[] = [undefined, "PENDING", "IN_REVIEW", "APPROVED", "REJECTED"];
const formatDate = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

/** Pengeluaran proyek: ringkasan anggaran, daftar dengan filter status, ajukan, dan detail beserta persetujuan. */
export default function CostOutPage() {
  const { id } = useParams<{ id: string }>();
  const trail = getBreadcrumbTrail(usePathname());
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const canView = hasPermission(user, "cost.out.view");
  const canCreate = hasPermission(user, "cost.out.create");
  const [status, setStatus] = useState<CostOutStatus | undefined>();
  const list = useCostOuts(id, status);
  const [submitting, setSubmitting] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && user && !canView) router.replace(`/cost/projects/${id}`);
  }, [canView, id, isLoading, router, user]);

  if (!canView) return null;
  const data = list.data;
  const notFound = isAxiosError(list.error) && list.error.response?.status === 404;
  const rows = data?.costOuts ?? [];
  const remaining = Number(data?.summary.remainingBudget ?? 0);

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <PageHeader title="Project Cost Out" breadcrumbs={[...trail, data?.project.name ?? "Detail", "Project Cost Out"]} />
        <div className="space-y-4 p-4">

          {list.isLoading && !data ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map((item) => (
                  <Skeleton key={item} className="h-20 rounded-xl" />
                ))}
              </div>
              <Skeleton className="h-64 rounded-xl" />
            </div>
          ) : list.isError || !data ? (
            <div className="rounded-xl border border-dashed border-neutral-border bg-white py-16 text-center text-sm text-ink-muted">
              {notFound ? "Proyek tidak ditemukan atau Anda tidak ditugaskan ke proyek ini." : errorMessage(list.error, "Gagal memuat pengeluaran.")}
              {!notFound && (
                <button type="button" className="ml-1 cursor-pointer font-medium text-danger underline" onClick={() => list.refetch()}>
                  Coba lagi
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <SummaryCard icon={Wallet} label="Anggaran" value={formatRupiah(Number(data.summary.budget))} note={`RAB ${formatRupiah(Number(data.summary.totalRab))}`} />
                <SummaryCard icon={CheckCircle2} label="Pengeluaran disetujui" value={formatRupiah(Number(data.summary.approved))} tone="green" />
                <SummaryCard
                  icon={Clock}
                  label="Menunggu persetujuan"
                  value={formatRupiah(Number(data.summary.pending))}
                  note={`${data.summary.pendingCount} pengajuan${data.summary.rejectedCount ? ` · ${data.summary.rejectedCount} ditolak` : ""}`}
                  tone="amber"
                />
                <SummaryCard
                  icon={Receipt}
                  label="Sisa anggaran"
                  value={formatRupiah(remaining)}
                  note={remaining < 0 ? "Melebihi anggaran" : "Anggaran dikurangi yang disetujui"}
                  tone={remaining < 0 ? "red" : "blue"}
                />
              </div>

              <section className="space-y-4 rounded-xl border border-neutral-border bg-white p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h1 className="flex items-center gap-2 text-base font-semibold text-ink">
                      <Receipt className="size-4 text-primary" />
                      Pengeluaran
                    </h1>
                    <p className="text-sm text-ink-muted">{data.project.name} · dihitung sebagai biaya aktual setelah disetujui</p>
                  </div>
                  {canCreate && (
                    <Button type="button" onClick={() => setSubmitting(true)} className="shrink-0 bg-primary text-white hover:bg-primary-hover">
                      <Plus className="size-4" />
                      Ajukan Pengeluaran
                    </Button>
                  )}
                </div>

                <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter status">
                  {STATUS_FILTERS.map((value) => (
                    <button
                      key={value ?? "ALL"}
                      type="button"
                      role="tab"
                      aria-selected={status === value}
                      onClick={() => setStatus(value)}
                      className={cn(
                        "cursor-pointer rounded-full border px-3 py-1 text-sm",
                        status === value ? "border-primary bg-primary-surface font-medium text-primary" : "border-neutral-border text-ink-secondary hover:bg-neutral-surface",
                      )}
                    >
                      {value ? COST_OUT_STATUS_LABEL[value] : "Semua"}
                    </button>
                  ))}
                </div>

                {rows.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-neutral-border py-12 text-center text-sm text-ink-muted">
                    {status ? `Tidak ada pengeluaran berstatus ${COST_OUT_STATUS_LABEL[status]}.` : "Belum ada pengeluaran."}{" "}
                    {!status && canCreate ? "Klik Ajukan Pengeluaran untuk mencatat biaya proyek." : ""}
                  </div>
                ) : (
                  <div className={cn("overflow-x-auto rounded-xl border border-neutral-border", list.isPlaceholderData && "opacity-60")}>
                    <Table className="min-w-[900px]">
                      <TableHeader>
                        <TableRow className="bg-neutral-surface">
                          <TableHead>Tanggal</TableHead>
                          <TableHead className="min-w-44">Kegiatan</TableHead>
                          <TableHead className="min-w-44">Pekerjaan WBS</TableHead>
                          <TableHead>Vendor</TableHead>
                          <TableHead className="text-right">Total</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Pengaju</TableHead>
                          <TableHead className="text-right">Aksi</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {rows.map((row) => (
                          <TableRow key={row.id}>
                            <TableCell className="whitespace-nowrap">{formatDate(row.transactionDate)}</TableCell>
                            <TableCell className="break-words">
                              {row.activityName}
                              <p className="text-xs text-ink-subtle">{row.itemCount} item</p>
                            </TableCell>
                            <TableCell className="break-words">
                              <span className="text-ink-secondary tabular-nums">{row.wbsItem.code}</span> {row.wbsItem.description}
                            </TableCell>
                            <TableCell className="break-words">{row.vendor.name}</TableCell>
                            <TableCell className="text-right font-medium whitespace-nowrap tabular-nums">{formatRupiah(Number(row.totalAmount))}</TableCell>
                            <TableCell>
                              <CostOutStatusBadge status={row.status} />
                            </TableCell>
                            <TableCell className="break-words">{row.submittedBy?.name ?? "-"}</TableCell>
                            <TableCell className="text-right">
                              <Button type="button" variant="outline" size="sm" onClick={() => setOpenId(row.id)}>
                                Detail
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </section>
            </>
          )}
        </div>

        {submitting && data && <CostOutDialog projectId={id} summary={data.summary} onClose={() => setSubmitting(false)} />}
        {openId && <CostOutDetailDialog projectId={id} costOutId={openId} onClose={() => setOpenId(null)} />}
      </SidebarInset>
    </SidebarProvider>
  );
}
