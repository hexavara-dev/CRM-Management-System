"use client";

import { isAxiosError } from "axios";
import { AlertTriangle, CalendarRange, FilePen, FileText, Layers, Pencil, Plus, ReceiptText, Trash2, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { PageIntro } from "@/components/PageIntro";
import { SectionCard } from "@/components/SectionCard";
import { PageHeader } from "@/components/PageHeader";
import { getBreadcrumbTrail } from "@/components/PageHeading";
import { AppSidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { CostAddendumRow } from "@/hooks/use-cost-addendums";
import { useCostBudgetLabel } from "@/hooks/use-cost-projects";
import { type CostTerminRow, useCostTerminMutations, useCostTermins } from "@/hooks/use-cost-termins";
import { errorMessage } from "@/hooks/use-projects";
import { formatRupiah } from "@/lib/helper";
import { hasPermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { PaymentStatusBadge } from "../cost-in/components/payment-status";
import { AddendumTab } from "./components/addendum-tab";
import { AllocationDialog } from "./components/allocation-dialog";
import { TerminDialog } from "./components/termin-dialog";

function SummaryCard({
  icon: Icon,
  label,
  value,
  note,
  warn,
  tone = "primary",
}: { icon: LucideIcon; label: string; value: string; note?: string; warn?: boolean; tone?: "primary" | "warning" }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-neutral-border bg-white p-4">
      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", tone === "warning" ? "bg-warning-bg text-warning" : "bg-primary-surface text-primary")}>
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-ink-muted">{label}</p>
        <p className="truncate text-lg font-semibold text-ink tabular-nums">{value}</p>
        {note && <p className={cn("text-xs", warn ? "text-danger" : "text-ink-muted")}>{note}</p>}
      </div>
    </div>
  );
}

const formatVolume = (value: string) => Number(value).toLocaleString("id-ID", { maximumFractionDigits: 3 });

/** Kontrak proyek: tab Termin (penagihan + alokasi volume) dan tab Adendum (perubahan nilai kontrak). */
export default function CostContractPage() {
  const { id } = useParams<{ id: string }>();
  const budgetLabel = useCostBudgetLabel(id);
  const trail = getBreadcrumbTrail(usePathname());
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const canView = hasPermission(user, "cost.planning.view");
  const canManage = hasPermission(user, "cost.planning.manage");
  const overview = useCostTermins(id);
  const { remove } = useCostTerminMutations(id);
  const [dialog, setDialog] = useState<{ termin?: CostTerminRow } | null>(null);
  const [allocating, setAllocating] = useState<CostTerminRow | null>(null);
  const [deleting, setDeleting] = useState<CostTerminRow | null>(null);
  const [addendumDialog, setAddendumDialog] = useState<{ addendum?: CostAddendumRow } | null>(null);
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab") === "adendum" ? "adendum" : "termin";
  const changeTab = (value: string) => router.replace(`/cost/projects/${id}/contract?tab=${value}`, { scroll: false });

  useEffect(() => {
    if (!isLoading && user && !canView) router.replace(`/cost/projects/${id}`);
  }, [canView, id, isLoading, router, user]);

  if (!canView) return null;
  const data = overview.data;
  const notFound = isAxiosError(overview.error) && overview.error.response?.status === 404;
  const termins = data?.termins ?? [];
  const leaves = data?.leaves ?? [];
  const difference = Number(data?.summary.terminDifference ?? 0);
  const byProgress = Boolean(data?.project.isTerminByProgress);

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <PageHeader title="Contract" breadcrumbs={[...trail, data?.project.name ?? "Detail", "Contract"]} />
        <div className="space-y-4 p-4">
          <PageIntro icon={FileText} title="Contract" description="Manage Contract" />

          {overview.isLoading ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map((item) => (
                  <Skeleton key={item} className="h-20 rounded-xl" />
                ))}
              </div>
              <Skeleton className="h-48 rounded-xl" />
              <Skeleton className="h-48 rounded-xl" />
            </div>
          ) : overview.isError || !data ? (
            <div className="rounded-xl border border-dashed border-neutral-border bg-white py-16 text-center text-sm text-ink-muted">
              {notFound ? "Proyek tidak ditemukan atau Anda tidak ditugaskan ke proyek ini." : errorMessage(overview.error, "Gagal memuat kontrak.")}
              {!notFound && (
                <button type="button" className="ml-1 cursor-pointer font-medium text-danger underline" onClick={() => overview.refetch()}>
                  Coba lagi
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <SummaryCard
                  icon={FilePen}
                  label="Nilai kontrak"
                  value={formatRupiah(Number(data.summary.contractValue))}
                  note={`Anggaran ${formatRupiah(Number(data.summary.budget))}`}
                />
                <SummaryCard
                  icon={ReceiptText}
                  tone="warning"
                  label="Total termin"
                  value={formatRupiah(Number(data.summary.totalTermin))}
                  note={
                    difference === 0
                      ? "Sama dengan nilai kontrak"
                      : difference > 0
                        ? `Kurang ${formatRupiah(difference)} dari nilai kontrak`
                        : `Lebih ${formatRupiah(-difference)} dari nilai kontrak`
                  }
                  warn={difference !== 0}
                />
                <SummaryCard icon={Plus} label="Total adendum" value={formatRupiah(Number(data.summary.totalAdendum))} />
                <SummaryCard
                  icon={Layers}
                  tone="warning"
                  label="Pekerjaan belum teralokasi penuh"
                  value={`${data.summary.unallocatedItems} dari ${leaves.length}`}
                />
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <Tabs value={tab} onValueChange={changeTab} className="flex-1">
                  <TabsList variant="line" className="h-auto w-full justify-start gap-0 border-b border-neutral-border p-0">
                    {(["termin", "adendum"] as const).map((value) => (
                      <TabsTrigger
                        key={value}
                        value={value}
                        className="h-auto flex-none rounded-none px-6 py-3 text-base after:bottom-[-1px] after:bg-primary data-active:bg-primary-surface data-active:text-primary"
                      >
                        {value === "termin" ? "Termin" : "Adendum"}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
                {canManage && (
                  <Button
                    type="button"
                    onClick={() => (tab === "adendum" ? setAddendumDialog({}) : setDialog({}))}
                    size="lg"
                    className="shrink-0 bg-primary text-white hover:bg-primary-hover"
                  >
                    <Plus className="size-4" />
                    {tab === "adendum" ? "Add Adendum" : "Add Termin"}
                  </Button>
                )}
              </div>

              {tab === "adendum" ? (
                <AddendumTab projectId={id} canManage={canManage} dialog={addendumDialog} onDialog={setAddendumDialog} />
              ) : (
              <>
              <SectionCard
                icon={CalendarRange}
                title="Termin"
                subtitle={`Skema dan pembayaran berdasarkan termin kontrak · ${byProgress ? "berdasarkan progress" : "tidak berdasarkan progress"}`}
              >

                {termins.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-neutral-border py-12 text-center text-sm text-ink-muted">
                    Belum ada termin. {canManage ? "Klik Add Termin untuk menyusun jadwal penagihan." : ""}
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-neutral-border">
                    <Table className="min-w-[960px]">
                      <TableHeader>
                        <TableRow className="bg-neutral-surface">
                          <TableHead>Termin</TableHead>
                          <TableHead>Keterangan</TableHead>
                          {byProgress && <TableHead className="text-right">Progress</TableHead>}
                          <TableHead className="text-right">Nominal</TableHead>
                          <TableHead className="text-right">Nilai Rencana Pekerjaan</TableHead>
                          <TableHead className="text-right">Diterima</TableHead>
                          <TableHead>Status</TableHead>
                          {canManage && <TableHead className="text-right">Aksi</TableHead>}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {termins.map((termin) => (
                          <TableRow key={termin.id}>
                            <TableCell className="font-medium whitespace-nowrap">
                              <span className={cn(termin.category === "ADENDUM" && "text-[#6941C6]")}>{termin.label}</span>
                            </TableCell>
                            <TableCell className="max-w-xs break-words">{termin.description || "-"}</TableCell>
                            {byProgress && (
                              <TableCell className="text-right tabular-nums">{termin.progressPercent ? `${Number(termin.progressPercent)}%` : "-"}</TableCell>
                            )}
                            <TableCell className="text-right whitespace-nowrap tabular-nums">{formatRupiah(Number(termin.nominal))}</TableCell>
                            <TableCell className="text-right whitespace-nowrap tabular-nums">{formatRupiah(Number(termin.plannedValue))}</TableCell>
                            <TableCell className="text-right whitespace-nowrap tabular-nums">{formatRupiah(Number(termin.received))}</TableCell>
                            <TableCell>
                              <PaymentStatusBadge status={termin.status} />
                            </TableCell>
                            {canManage && (
                              <TableCell>
                                <div className="flex justify-end gap-1">
                                  <Button type="button" variant="outline" size="sm" onClick={() => setAllocating(termin)}>
                                    Atur Alokasi
                                  </Button>
                                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Ubah ${termin.label}`} onClick={() => setDialog({ termin })}>
                                    <Pencil className="size-4" />
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label={`Hapus ${termin.label}`}
                                    disabled={Number(termin.received) > 0}
                                    title={Number(termin.received) > 0 ? "Termin sudah menerima pemasukan" : undefined}
                                    className="text-danger hover:text-danger"
                                    onClick={() => setDeleting(termin)}
                                  >
                                    <Trash2 className="size-4" />
                                  </Button>
                                </div>
                              </TableCell>
                            )}
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </SectionCard>

              <SectionCard icon={Layers} title="Alokasi Volume Pekerjaan" subtitle="Rencana volume setiap pekerjaan yang diselesaikan pada tiap termin.">
                {leaves.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-neutral-border py-12 text-center text-sm text-ink-muted">
                    Belum ada pekerjaan.{" "}
                    <Link href={`/cost/projects/${id}/wbs`} className="font-medium text-primary hover:underline">
                      Susun WBS & {budgetLabel}
                    </Link>{" "}
                    terlebih dahulu.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-neutral-border">
                    <Table className="min-w-[720px]">
                      <TableHeader>
                        <TableRow className="bg-neutral-surface">
                          <TableHead className="w-16">Kode</TableHead>
                          <TableHead className="min-w-48">Pekerjaan</TableHead>
                          <TableHead className="text-right">Volume</TableHead>
                          {termins.map((termin) => (
                            <TableHead key={termin.id} className="text-right whitespace-nowrap">
                              {termin.label}
                            </TableHead>
                          ))}
                          <TableHead className="text-right">Sisa</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {leaves.map((leaf) => {
                          const remaining = Number(leaf.remaining);
                          return (
                            <TableRow key={leaf.id}>
                              <TableCell className="text-ink-secondary tabular-nums">{leaf.code}</TableCell>
                              <TableCell className="break-words">{leaf.description}</TableCell>
                              <TableCell className="text-right whitespace-nowrap tabular-nums">
                                {formatVolume(leaf.volume)} {leaf.unit}
                              </TableCell>
                              {termins.map((termin) => {
                                const allocation = termin.allocations.find((item) => item.wbsItemId === leaf.id);
                                return (
                                  <TableCell key={termin.id} className="text-right tabular-nums">
                                    {allocation ? formatVolume(allocation.volume) : <span className="text-ink-subtle">-</span>}
                                  </TableCell>
                                );
                              })}
                              <TableCell className={cn("text-right font-medium tabular-nums", remaining > 0 ? "text-warning" : "text-success")}>
                                {remaining > 0 ? formatVolume(leaf.remaining) : "Habis"}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}
                {termins.length === 0 && leaves.length > 0 && (
                  <p className="flex items-center gap-2 text-sm text-ink-muted">
                    <AlertTriangle className="size-4 text-warning" />
                    Tambahkan termin terlebih dahulu untuk mengalokasikan volume.
                  </p>
                )}
              </SectionCard>
              </>
              )}
            </>
          )}
        </div>

        {dialog && data && (
          <TerminDialog projectId={id} byProgress={byProgress} termin={dialog.termin} termins={termins} onClose={() => setDialog(null)} />
        )}
        {allocating && <AllocationDialog projectId={id} termin={allocating} leaves={leaves} onClose={() => setAllocating(null)} />}
        <ConfirmModal
          isOpen={!!deleting}
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            if (!deleting) return;
            try {
              await remove.mutateAsync(deleting.id);
              setDeleting(null);
            } catch {
              // Pesan error ditampilkan oleh mutation.
            }
          }}
          title="Hapus Termin"
          description={
            deleting
              ? `Hapus ${deleting.label}${deleting.allocations.length ? ` beserta alokasi ${deleting.allocations.length} pekerjaannya` : ""}? Nomor termin sesudahnya akan bergeser.`
              : ""
          }
          confirmLabel="Hapus"
          loading={remove.isPending}
        />
      </SidebarInset>
    </SidebarProvider>
  );
}
