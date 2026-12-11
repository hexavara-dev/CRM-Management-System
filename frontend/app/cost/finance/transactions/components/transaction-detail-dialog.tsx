"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { FileCard } from "@/components/ui/multi-file-dropzone";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { type FinanceTransactionDetail, type FinanceTransactionStatus, useFinanceTransaction, useFinanceTransactionMutations } from "@/hooks/use-finance-transactions";
import { errorMessage } from "@/hooks/use-projects";
import { formatRupiah } from "@/lib/helper";
import { cn } from "@/lib/utils";
import { STATUS_CLASS, STATUS_LABEL, TYPE_CLASS, TYPE_LABEL, formatTrxDate, personLabel } from "./types";
import { ReferenceLink } from "./reference-link";

function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={cn("min-w-0", wide && "sm:col-span-2")}>
      <p className="text-sm text-ink-muted">{label}</p>
      <div className="mt-1 font-medium break-words text-ink">{children}</div>
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-neutral-border">
      <h3 className="border-b border-neutral-border px-5 py-4 text-base font-semibold text-primary">{title}</h3>
      <div className="grid gap-x-8 gap-y-5 px-5 py-5 sm:grid-cols-2">{children}</div>
    </section>
  );
}

export function StatusPill({ status }: { status: FinanceTransactionStatus }) {
  return <span className={cn("inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap", STATUS_CLASS[status])}>{STATUS_LABEL[status]}</span>;
}

/** Detail transaksi: informasi, lampiran, riwayat, serta aksi konfirmasi/tolak/ubah/hapus sesuai hak pengguna. */
export function TransactionDetailDialog({ id, onClose, onEdit }: { id: string; onClose: () => void; onEdit: (transaction: FinanceTransactionDetail) => void }) {
  const detail = useFinanceTransaction(id);
  const { confirm, reject, remove } = useFinanceTransactionMutations();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [deleting, setDeleting] = useState(false);
  const row = detail.data;
  const transfer = row?.type === "TRANSFER";
  const reviewed = row?.status === "REJECTED" ? "Ditolak" : "Dikonfirmasi";
  const busy = confirm.isPending || reject.isPending || remove.isPending;

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
        <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
          <div className="border-b border-neutral-border py-5 pr-14 pl-6">
            <DialogTitle className="text-xl font-semibold text-ink">Detail {row?.number ?? "Transaksi"}</DialogTitle>
            <DialogDescription className="sr-only">Informasi, lampiran, dan riwayat transaksi kas & bank.</DialogDescription>
          </div>
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-6">
            {detail.isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-40 rounded-xl" />
                <Skeleton className="h-32 rounded-xl" />
              </div>
            ) : detail.isError || !row ? (
              <div className="rounded-xl border border-dashed border-neutral-border py-10 text-center text-sm text-ink-muted">
                {errorMessage(detail.error, "Gagal memuat transaksi.")}
                <button type="button" className="ml-1 cursor-pointer font-medium text-danger underline" onClick={() => detail.refetch()}>
                  Coba lagi
                </button>
              </div>
            ) : (
              <>
                {row.status === "REJECTED" && row.rejectionReason && (
                  <p className="rounded-xl border border-danger bg-danger-bg px-5 py-4 text-sm text-danger">
                    <span className="font-semibold">Alasan ditolak:</span> {row.rejectionReason}
                  </p>
                )}
                <Card title="Informasi Transaksi">
                  <Field label="No. Transaksi">{row.number}</Field>
                  <Field label="Referensi">
                    <ReferenceLink row={row} onNavigate={onClose} />
                  </Field>
                  <Field label="Tanggal">{formatTrxDate(row.transactionDate)}</Field>
                  {transfer ? (
                    <Field label="Rekening Tujuan">{row.targetAccount?.name ?? "-"}</Field>
                  ) : (
                    <Field label="Kategori Pengeluaran">{row.category?.name ?? "-"}</Field>
                  )}
                  <Field label={transfer ? "Rekening Asal" : "Rekening"}>{row.account.name}</Field>
                  <Field label="Jumlah">{formatRupiah(Number(row.amount))}</Field>
                  <Field label="Jenis">
                    <span className={TYPE_CLASS[row.type]}>{TYPE_LABEL[row.type]}</span>
                  </Field>
                  <Field label="Proyek">{row.project?.name ?? "Non-project"}</Field>
                  <Field label="Keterangan" wide>
                    {row.description || "-"}
                  </Field>
                </Card>
                <section className="rounded-xl border border-neutral-border">
                  <h3 className="border-b border-neutral-border px-5 py-4 text-base font-semibold text-primary">Lampiran</h3>
                  <div className="grid gap-3 px-5 py-5 sm:grid-cols-2">
                    {row.attachments.length ? (
                      row.attachments.map((file) => <FileCard key={file.id} name={file.fileName} size={file.fileSize} type={file.fileType} href={file.fileUrl} />)
                    ) : (
                      <p className="text-sm text-ink-muted">Tidak ada lampiran.</p>
                    )}
                  </div>
                </section>
                <Card title="Riwayat">
                  <Field label="Dibuat Oleh">{personLabel(row.createdBy)}</Field>
                  <Field label={`${reviewed} Oleh`}>{personLabel(row.confirmedBy)}</Field>
                  <Field label="Dibuat Pada">{formatTrxDate(row.createdAt)}</Field>
                  <Field label={`${reviewed} Pada`}>{row.confirmedAt ? formatTrxDate(row.confirmedAt) : "-"}</Field>
                  <Field label="Status">
                    <StatusPill status={row.status} />
                  </Field>
                </Card>
              </>
            )}
          </div>
          {row && (row.canConfirm || row.canEdit || row.canDelete) && (
            <div className="mx-6 flex flex-wrap justify-end gap-3 border-t border-neutral-border py-5">
              {row.canDelete && (
                <Button type="button" variant="outline" className="h-11 border-danger text-danger hover:bg-danger-bg hover:text-danger" disabled={busy} onClick={() => setDeleting(true)}>
                  Hapus
                </Button>
              )}
              {row.canEdit && (
                <Button type="button" variant="outline" className="h-11 border-primary text-primary hover:bg-primary-surface hover:text-primary" disabled={busy} onClick={() => onEdit(row)}>
                  Edit
                </Button>
              )}
              {row.canConfirm && (
                <>
                  <Button type="button" variant="outline" className="h-11 border-danger text-danger hover:bg-danger-bg hover:text-danger" disabled={busy} onClick={() => setRejecting(true)}>
                    Tolak
                  </Button>
                  <Button type="button" className="h-11" disabled={busy} onClick={() => confirm.mutate(row.id)}>
                    {confirm.isPending ? "Mengonfirmasi..." : "Konfirmasi"}
                  </Button>
                </>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmModal
        isOpen={rejecting}
        onClose={() => setRejecting(false)}
        onConfirm={async () => {
          if (!row || !reason.trim()) return;
          try {
            await reject.mutateAsync({ id: row.id, reason: reason.trim() });
            setRejecting(false);
            setReason("");
          } catch {
            // Pesan error ditampilkan oleh mutation.
          }
        }}
        title="Tolak Transaksi"
        description={`Tolak ${row?.number ?? "transaksi"}? Pembuat bisa memperbaiki lalu mengajukan ulang.`}
        confirmLabel="Tolak"
        confirmDisabled={!reason.trim()}
        loading={reject.isPending}
        variant="split"
      >
        <div className="px-5 pb-2">
          <Textarea value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Alasan penolakan" maxLength={1000} aria-label="Alasan penolakan" />
        </div>
      </ConfirmModal>
      <ConfirmModal
        isOpen={deleting}
        onClose={() => setDeleting(false)}
        onConfirm={async () => {
          if (!row) return;
          try {
            await remove.mutateAsync(row.id);
            setDeleting(false);
            onClose();
          } catch {
            // Pesan error ditampilkan oleh mutation.
          }
        }}
        title="Hapus Transaksi"
        description={`Hapus ${row?.number ?? "transaksi"} beserta lampirannya? Tindakan ini tidak dapat dibatalkan.`}
        confirmLabel="Delete"
        loading={remove.isPending}
        variant="split"
      />
    </>
  );
}
