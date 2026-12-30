"use client";

import { isAxiosError } from "axios";
import { CalendarDays, CheckCircle2, Clock3, Eye, Landmark, Layers, Pencil, Printer, Receipt, Trash2, UserRound, X, XCircle, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { COST_OUT_STATUS_LABEL, type CostOutDetail, type CostOutStatus, useCostOutDetail, useCostOutMutations, type CostOutSummary } from "@/hooks/use-cost-out";
import { errorMessage } from "@/hooks/use-projects";
import { formatRupiah } from "@/lib/helper";
import { cn } from "@/lib/utils";
import { printProof } from "../../cost-in/components/cost-in-detail";
import { ApproveCostOutDialog, RejectCostOutDialog } from "./review-dialogs";

const formatDate = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
const formatDateTime = (value: string) =>
  new Date(value).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).replace(",", "");
const formatQuantity = (value: string) => Number(value).toLocaleString("id-ID", { maximumFractionDigits: 3 });

export const STATUS_PILL: Record<CostOutStatus, string> = {
  PENDING: "bg-warning-bg text-warning",
  IN_REVIEW: "bg-info-bg text-info",
  APPROVED: "bg-success-bg text-success",
  REJECTED: "bg-danger-bg text-danger",
};

function InfoRow({ icon: Icon, label, children, tone = "primary" }: { icon: LucideIcon; label: string; children: React.ReactNode; tone?: "primary" | "warning" }) {
  return (
    <div className="flex items-start gap-3">
      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", tone === "warning" ? "bg-warning-bg text-warning" : "bg-primary-surface text-primary")}>
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-sm text-ink-muted">{label}</p>
        <div className="font-medium break-words text-ink">{children}</div>
      </div>
    </div>
  );
}

/**
 * Detail pengeluaran: rincian item, data transaksi, persetujuan, nota, serta ubah/hapus sesuai hak dan status.
 * onEdit tidak diisi (mis. di halaman Approvals) = tombol Edit disembunyikan.
 */
export function CostOutDetailDialog({
  projectId,
  costOutId,
  summary,
  onClose,
  onEdit,
}: {
  projectId: string;
  costOutId: string;
  /** Ringkasan proyek untuk peringatan batas biaya saat approve. */
  summary?: CostOutSummary;
  onClose: () => void;
  onEdit?: (detail: CostOutDetail) => void;
}) {
  const detail = useCostOutDetail(projectId, costOutId);
  const { remove } = useCostOutMutations(projectId);
  const [review, setReview] = useState<"approve" | "reject" | null>(null);
  const [deleting, setDeleting] = useState(false);
  const data = detail.data;
  const notFound = isAxiosError(detail.error) && detail.error.response?.status === 404;
  const open = data && (data.status === "PENDING" || data.status === "IN_REVIEW");

  return (
    <>
      <Dialog open={!review && !deleting} onOpenChange={(value) => !value && onClose()}>
        <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl">
          <div className="border-b border-neutral-border px-6 py-5">
            <DialogTitle className="text-xl font-semibold text-ink">Detail Cost Out</DialogTitle>
            <DialogDescription className="sr-only">Rincian pengeluaran, data transaksi, dan persetujuan.</DialogDescription>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
            {detail.isLoading ? (
              <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
                <Skeleton className="h-64 rounded-xl" />
                <Skeleton className="h-64 rounded-xl" />
              </div>
            ) : detail.isError || !data ? (
              <div className="rounded-xl border border-dashed border-neutral-border py-10 text-center text-sm text-ink-muted">
                {notFound ? "Pengeluaran tidak ditemukan atau sudah dihapus." : errorMessage(detail.error, "Gagal memuat detail pengeluaran.")}
                {!notFound && (
                  <button type="button" className="ml-1 cursor-pointer font-medium text-danger underline" onClick={() => detail.refetch()}>
                    Coba lagi
                  </button>
                )}
              </div>
            ) : (
              <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
                <div className="min-w-0 space-y-5">
                  <section className="overflow-hidden rounded-xl border border-neutral-border">
                    <div className="px-5 py-4">
                      <h3 className="text-lg font-semibold text-ink">Cost Information</h3>
                      <p className="text-sm text-ink-muted">
                        {data.activityName}{data.vendor && ` · ${data.vendor.name}`}
                      </p>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[560px] text-sm">
                        <thead className="bg-neutral-surface text-xs tracking-wide text-ink-secondary uppercase">
                          <tr>
                            <th className="px-5 py-3 text-left font-medium">Description</th>
                            <th className="px-3 py-3 text-left font-medium">CBS Category</th>
                            <th className="px-3 py-3 text-right font-medium">Unit Cost</th>
                            <th className="px-3 py-3 text-right font-medium">Qty</th>
                            <th className="px-5 py-3 text-right font-medium">Total</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.items.map((item) => (
                            <tr key={item.id} className="border-t border-neutral-border">
                              <td className="px-5 py-3 font-semibold break-words text-ink">{item.description}</td>
                              <td className="px-3 py-3 text-ink-secondary">{item.category.name}</td>
                              <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums">{formatRupiah(Number(item.unitCost))}</td>
                              <td className="px-3 py-3 text-right tabular-nums">{formatQuantity(item.quantity)}</td>
                              <td className="px-5 py-3 text-right font-semibold whitespace-nowrap tabular-nums">{formatRupiah(Number(item.total))}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="flex items-center justify-between gap-3 border-t border-neutral-border px-5 py-4">
                      <span className="text-sm text-ink-secondary">Total Amount</span>
                      <span className="text-2xl font-bold text-ink tabular-nums">{formatRupiah(Number(data.totalAmount))}</span>
                    </div>
                  </section>

                  {open && data.canReview && (
                    <section className="flex flex-col gap-4 rounded-xl border border-primary-focus bg-primary-surface px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h3 className="text-lg font-semibold text-ink">Menunggu Persetujuan</h3>
                        <p className="text-sm text-ink-secondary">Pastikan Anda telah meninjau detail sebelum menyetujui atau menolak.</p>
                      </div>
                      <div className="flex shrink-0 gap-3">
                        <Button type="button" variant="outline" className="border-danger/40 bg-white text-danger hover:bg-danger-bg hover:text-danger" onClick={() => setReview("reject")}>
                          <X className="size-4" />
                          Reject
                        </Button>
                        <Button type="button" className="bg-success text-white hover:bg-success-hover" onClick={() => setReview("approve")}>
                          <CheckCircle2 className="size-4" />
                          Approve
                        </Button>
                      </div>
                    </section>
                  )}

                  {data.status === "REJECTED" && data.rejectionReason && (
                    <section className="rounded-xl border border-danger/30 bg-danger-bg px-5 py-4 text-sm text-danger-pressed">
                      <p className="font-semibold">Alasan penolakan</p>
                      <p className="mt-1 break-words">{data.rejectionReason}</p>
                    </section>
                  )}
                </div>

                <section className="space-y-5 rounded-xl border border-neutral-border p-5">
                  <h3 className="text-lg font-semibold text-ink">Transaction Data</h3>
                  <InfoRow icon={Clock3} label="Status" tone="warning">
                    <span className={cn("mt-1 inline-flex rounded-full px-3 py-1 text-sm font-medium", STATUS_PILL[data.status])}>{COST_OUT_STATUS_LABEL[data.status]}</span>
                  </InfoRow>
                  <InfoRow icon={CalendarDays} label="Date">
                    {formatDate(data.transactionDate)}
                  </InfoRow>
                  <InfoRow icon={Layers} label="WBS Item">
                    {data.wbsItem ? [data.wbsItem.code, data.wbsItem.description].filter(Boolean).join(" - ") : "-"}
                  </InfoRow>
                  <InfoRow icon={UserRound} label="Submitted By">
                    {data.submittedBy?.name ?? "-"}
                  </InfoRow>
                  {(data.status === "APPROVED" || data.status === "REJECTED") && (
                    <InfoRow icon={data.status === "APPROVED" ? CalendarDays : XCircle} label={data.status === "APPROVED" ? "Approved By" : "Rejected By"}>
                      {data.reviewedBy?.name ?? "-"}
                      {data.reviewedAt && ` - ${formatDateTime(data.reviewedAt)}`}
                    </InfoRow>
                  )}
                  {data.financeTransaction && (
                    <InfoRow icon={Landmark} label="Dibayar dari">
                      {data.financeTransaction.account.name}
                      {data.financeTransaction.category && ` · ${data.financeTransaction.category.name}`}
                      <span className="text-ink-muted"> ({data.financeTransaction.number})</span>
                    </InfoRow>
                  )}
                  {data.paymentProof && (
                    <InfoRow icon={Receipt} label="Bukti Pembayaran">
                      <a href={data.paymentProof.fileUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                        {data.paymentProof.fileName || "Lihat bukti"}
                      </a>
                    </InfoRow>
                  )}
                </section>
              </div>
            )}
          </div>

          {data && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-border px-6 py-4">
              <div className="flex flex-wrap gap-3">
                <Button asChild variant="outline" className="border-success text-success hover:bg-success-bg hover:text-success">
                  <a href={data.nota.fileUrl} target="_blank" rel="noreferrer" title={data.nota.fileName ?? undefined}>
                    <Eye className="size-4" />
                    Lihat Nota
                  </a>
                </Button>
                <Button type="button" variant="outline" className="border-success text-success hover:bg-success-bg hover:text-success" onClick={() => printProof(data.nota.fileUrl)}>
                  <Printer className="size-4" />
                  Print Nota
                </Button>
              </div>
              <div className="flex gap-3">
                {onEdit && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!data.canEdit}
                    title={data.canEdit ? undefined : "Hanya pengaju yang bisa mengubah pengajuan Menunggu atau Ditolak"}
                    className="border-primary-border text-primary hover:bg-primary-surface hover:text-primary"
                    onClick={() => onEdit(data)}
                  >
                    <Pencil className="size-4" />
                    Edit
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  disabled={!data.canDelete}
                  title={data.canDelete ? undefined : "Hanya pengaju yang bisa menghapus pengajuan Menunggu atau Ditolak"}
                  className="border-danger text-danger hover:bg-danger-bg hover:text-danger"
                  onClick={() => setDeleting(true)}
                >
                  <Trash2 className="size-4" />
                  Delete
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {data && review === "approve" && <ApproveCostOutDialog projectId={projectId} target={data} summary={summary} onClose={() => setReview(null)} />}
      {data && review === "reject" && <RejectCostOutDialog projectId={projectId} target={data} onClose={() => setReview(null)} />}
      <ConfirmModal
        isOpen={deleting}
        onClose={() => setDeleting(false)}
        onConfirm={async () => {
          try {
            await remove.mutateAsync(costOutId);
            setDeleting(false);
            onClose();
          } catch {
            setDeleting(false);
          }
        }}
        variant="split"
        title="Delete Cost Out?"
        description={
          data
            ? `You are about to permanently delete "${data.activityName}" (${formatRupiah(Number(data.totalAmount))}). Its items and nota will also be deleted and this action cannot be undone.`
            : ""
        }
        confirmLabel="Delete"
        loading={remove.isPending}
      />
    </>
  );
}
