"use client";

import { isAxiosError } from "axios";
import { AlertTriangle, ArrowLeft, CalendarRange, FileSignature, Layers, Pencil, Plus, ReceiptText, Trash2, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { PageHeader } from "@/components/PageHeader";
import { getBreadcrumbTrail } from "@/components/PageHeading";
import { AppSidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { type CostTerminRow, useCostTerminMutations, useCostTermins } from "@/hooks/use-cost-termins";
import { errorMessage } from "@/hooks/use-projects";
import { formatRupiah } from "@/lib/helper";
import { hasPermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { PaymentStatusBadge } from "../cost-in/components/payment-status";
import { AllocationDialog } from "./components/allocation-dialog";
import { TerminDialog } from "./components/termin-dialog";

function SummaryCard({ icon: Icon, label, value, note, warn }: { icon: LucideIcon; label: string; value: string; note?: string; warn?: boolean }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-[#E4E4E7] bg-white p-4">
      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", warn ? "bg-[#FEF4E6] text-[#B54708]" : "bg-[#E8F3FB] text-[#1980C0]")}>
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-[#6b6b6b]">{label}</p>
        <p className="truncate text-lg font-semibold text-[#1f1f1f] tabular-nums">{value}</p>
        {note && <p className={cn("text-xs", warn ? "text-[#B54708]" : "text-[#6b6b6b]")}>{note}</p>}
      </div>
    </div>
  );
}

const formatVolume = (value: string) => Number(value).toLocaleString("id-ID", { maximumFractionDigits: 3 });

/** Termin penagihan, adendum, dan alokasi volume pekerjaan per termin. */
export default function CostTerminPage() {
  const { id } = useParams<{ id: string }>();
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
        <PageHeader title="Termin" breadcrumbs={[...trail, data?.project.name ?? "Detail", "Termin"]} />
        <div className="space-y-4 p-4">
          <Link href={`/cost/projects/${id}`} className="inline-flex items-center gap-1.5 text-sm text-[#1980C0] hover:underline">
            <ArrowLeft className="size-4" />
            Kembali ke detail proyek
          </Link>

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
            <div className="rounded-xl border border-dashed border-[#E4E4E7] bg-white py-16 text-center text-sm text-[#6b6b6b]">
              {notFound ? "Proyek tidak ditemukan atau Anda tidak ditugaskan ke proyek ini." : errorMessage(overview.error, "Gagal memuat termin.")}
              {!notFound && (
                <button type="button" className="ml-1 cursor-pointer font-medium text-[#D64545] underline" onClick={() => overview.refetch()}>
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
                  value={formatRupiah(Number(data.summary.contractValue))}
                  note={`Anggaran ${formatRupiah(Number(data.summary.budget))}`}
                />
                <SummaryCard
                  icon={ReceiptText}
                  label="Total termin"
                  value={formatRupiah(Number(data.summary.totalTermin))}
                  note={
                    difference === 0
                      ? "Sama dengan anggaran"
                      : difference > 0
                        ? `Kurang ${formatRupiah(difference)} dari anggaran`
                        : `Lebih ${formatRupiah(-difference)} dari anggaran`
                  }
                  warn={difference !== 0}
                />
                <SummaryCard icon={Plus} label="Total adendum" value={formatRupiah(Number(data.summary.totalAdendum))} />
                <SummaryCard
                  icon={Layers}
                  label="Pekerjaan belum teralokasi penuh"
                  value={`${data.summary.unallocatedItems} dari ${leaves.length}`}
                  warn={data.summary.unallocatedItems > 0}
                />
              </div>

              <section className="space-y-4 rounded-xl border border-[#E4E4E7] bg-white p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h1 className="flex items-center gap-2 text-base font-semibold text-[#1f1f1f]">
                      <CalendarRange className="size-4 text-[#1980C0]" />
                      Termin & Adendum
                    </h1>
                    <p className="text-sm text-[#6b6b6b]">
                      {data.project.name} · {byProgress ? "Termin berdasarkan progress" : "Termin tidak berdasarkan progress"}
                    </p>
                  </div>
                  {canManage && (
                    <Button type="button" onClick={() => setDialog({})} className="shrink-0 bg-[#1980C0] text-white hover:bg-[#166ea6]">
                      <Plus className="size-4" />
                      Tambah Termin
                    </Button>
                  )}
                </div>

                {termins.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#E4E4E7] py-12 text-center text-sm text-[#6b6b6b]">
                    Belum ada termin. {canManage ? "Klik Tambah Termin untuk menyusun jadwal penagihan." : ""}
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-[#E4E4E7]">
                    <Table className="min-w-[960px]">
                      <TableHeader>
                        <TableRow className="bg-[#F8FAFC]">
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
                                    className="text-[#D64545] hover:text-[#D64545]"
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
              </section>

              <section className="space-y-4 rounded-xl border border-[#E4E4E7] bg-white p-4 sm:p-5">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-semibold text-[#1f1f1f]">
                    <Layers className="size-4 text-[#1980C0]" />
                    Alokasi Volume Pekerjaan
                  </h2>
                  <p className="text-sm text-[#6b6b6b]">Rencana volume setiap pekerjaan yang diselesaikan pada tiap termin.</p>
                </div>
                {leaves.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#E4E4E7] py-12 text-center text-sm text-[#6b6b6b]">
                    Belum ada pekerjaan.{" "}
                    <Link href={`/cost/projects/${id}/wbs`} className="font-medium text-[#1980C0] hover:underline">
                      Susun WBS & RAB
                    </Link>{" "}
                    terlebih dahulu.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-[#E4E4E7]">
                    <Table className="min-w-[720px]">
                      <TableHeader>
                        <TableRow className="bg-[#F8FAFC]">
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
                              <TableCell className="text-[#475467] tabular-nums">{leaf.code}</TableCell>
                              <TableCell className="break-words">{leaf.description}</TableCell>
                              <TableCell className="text-right whitespace-nowrap tabular-nums">
                                {formatVolume(leaf.volume)} {leaf.unit}
                              </TableCell>
                              {termins.map((termin) => {
                                const allocation = termin.allocations.find((item) => item.wbsItemId === leaf.id);
                                return (
                                  <TableCell key={termin.id} className="text-right tabular-nums">
                                    {allocation ? formatVolume(allocation.volume) : <span className="text-[#98A2B3]">-</span>}
                                  </TableCell>
                                );
                              })}
                              <TableCell className={cn("text-right font-medium tabular-nums", remaining > 0 ? "text-[#B54708]" : "text-[#12833B]")}>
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
                  <p className="flex items-center gap-2 text-sm text-[#6b6b6b]">
                    <AlertTriangle className="size-4 text-[#B54708]" />
                    Tambahkan termin terlebih dahulu untuk mengalokasikan volume.
                  </p>
                )}
              </section>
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
