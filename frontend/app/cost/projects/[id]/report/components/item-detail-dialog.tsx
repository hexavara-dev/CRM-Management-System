"use client";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCostReportItem } from "@/hooks/use-cost-report";
import { errorMessage } from "@/hooks/use-projects";
import { formatRupiah } from "@/lib/helper";
import { cn } from "@/lib/utils";
import { UsageBar } from "./report-parts";

const rupiah = (value: string) => formatRupiah(Number(value));
const formatDate = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

/** Rincian satu pekerjaan: anggaran (RAB/RAP) vs aktual per kategori dan pengeluaran yang disetujui. */
export function ItemDetailDialog({ projectId, wbsItemId, onClose }: { projectId: string; wbsItemId: string; onClose: () => void }) {
  const { data, isLoading, isError, error } = useCostReportItem(projectId, wbsItemId);
  // Proyek RAB: batas biaya (setelah margin) berbeda dari anggaran; RAP keduanya sama.
  const withLimit = Boolean(data && data.item.limit !== data.item.rab);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{data ? `${data.item.code} ${data.item.description}` : "Detail Pekerjaan"}</DialogTitle>
          <DialogDescription>Anggaran vs biaya aktual (pengeluaran yang disetujui) untuk pekerjaan ini.</DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-16 rounded-xl" />
            <Skeleton className="h-32 rounded-xl" />
          </div>
        ) : isError || !data ? (
          <p className="py-8 text-center text-sm text-ink-muted">{errorMessage(error, "Gagal memuat detail pekerjaan.")}</p>
        ) : (
          <div className="space-y-5">
            <div className={cn("grid grid-cols-2 gap-3", withLimit ? "sm:grid-cols-5" : "sm:grid-cols-4")}>
              {[
                ["Anggaran", rupiah(data.item.rab)],
                ...(withLimit ? [["Batas biaya", rupiah(data.item.limit)]] : []),
                ["Aktual", rupiah(data.item.actual)],
                ["Menunggu", rupiah(data.item.pending)],
                ["Sisa", rupiah(data.item.remaining)],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg border border-neutral-border p-3">
                  <p className="text-xs text-ink-muted">{label}</p>
                  <p className={cn("text-sm font-semibold tabular-nums", label === "Sisa" && data.item.overBudget && "text-danger")}>{value}</p>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Per Kategori</h3>
              {data.categories.length === 0 ? (
                <p className="rounded-lg border border-dashed py-6 text-center text-sm text-ink-muted">Belum ada anggaran maupun pengeluaran.</p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-neutral-border">
                  <Table className="min-w-[560px]">
                    <TableHeader>
                      <TableRow className="bg-neutral-surface">
                        <TableHead>Kategori</TableHead>
                        <TableHead className="text-right">Anggaran</TableHead>
                        {withLimit && <TableHead className="text-right">Batas biaya</TableHead>}
                        <TableHead className="text-right">Aktual</TableHead>
                        <TableHead className="text-right">Menunggu</TableHead>
                        <TableHead className="w-40">Pemakaian</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.categories.map((row) => (
                        <TableRow key={row.id}>
                          <TableCell>{row.name}</TableCell>
                          <TableCell className="text-right tabular-nums">{rupiah(row.rab)}</TableCell>
                          {withLimit && <TableCell className="text-right tabular-nums">{rupiah(row.limit)}</TableCell>}
                          <TableCell className="text-right tabular-nums">{rupiah(row.actual)}</TableCell>
                          <TableCell className="text-right text-ink-muted tabular-nums">{rupiah(row.pending)}</TableCell>
                          <TableCell>
                            <UsageBar usage={row.usage} overBudget={row.overBudget} />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Pengeluaran Disetujui</h3>
              {data.costOuts.length === 0 ? (
                <p className="rounded-lg border border-dashed py-6 text-center text-sm text-ink-muted">Belum ada pengeluaran yang disetujui.</p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-neutral-border">
                  <Table className="min-w-[560px]">
                    <TableHeader>
                      <TableRow className="bg-neutral-surface">
                        <TableHead>Tanggal</TableHead>
                        <TableHead>Kegiatan</TableHead>
                        <TableHead>Vendor</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                        <TableHead>Nota</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.costOuts.map((out) => (
                        <TableRow key={out.id}>
                          <TableCell className="whitespace-nowrap">{formatDate(out.transactionDate)}</TableCell>
                          <TableCell className="break-words">{out.activityName}</TableCell>
                          <TableCell>{out.vendorName ?? "-"}</TableCell>
                          <TableCell className="text-right whitespace-nowrap tabular-nums">{rupiah(out.totalAmount)}</TableCell>
                          <TableCell>
                            <a href={out.notaFileUrl} target="_blank" rel="noreferrer" className="text-sm text-primary hover:underline">
                              Lihat
                            </a>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
