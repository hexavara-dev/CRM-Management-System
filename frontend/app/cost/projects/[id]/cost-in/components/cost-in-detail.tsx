"use client";

import { Eye, Pencil, Printer, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { COST_PAYMENT_STATUS_LABEL, type CostInOverview, type CostInRow, type CostTerminPaymentStatus } from "@/hooks/use-cost-in";
import { formatRupiah } from "@/lib/helper";
import { cn } from "@/lib/utils";

const STATUS_RANK: CostTerminPaymentStatus[] = ["UNPAID", "PARTIAL", "PAID"];

/** Ringkasan termin tujuan sebuah pemasukan. Data lama yang terbagi ke beberapa termin digabung. null = tanpa termin. */
export function terminInfo(costIn: CostInRow, termins: CostInOverview["termins"]) {
  const rows = costIn.allocations.map((allocation) => termins.find((termin) => termin.id === allocation.terminId)).filter((row) => row !== undefined);
  if (rows.length === 0) return null;
  return {
    label: rows.map((row) => row.label).join(", "),
    nominal: rows.reduce((sum, row) => sum + Number(row.nominal), 0),
    remaining: rows.reduce((sum, row) => sum + Number(row.remaining), 0),
    // Status terburuk dari termin terkait.
    status: rows.reduce<CostTerminPaymentStatus>((worst, row) => (STATUS_RANK.indexOf(row.status) < STATUS_RANK.indexOf(worst) ? row.status : worst), "PAID"),
  };
}

export const formatLongDate = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });

/** Cetak bukti lewat iframe same-origin (blob); bila file tidak bisa diambil, buka di tab baru untuk dicetak manual. */
export async function printProof(url: string) {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error("fetch failed");
    const blobUrl = URL.createObjectURL(await response.blob());
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
    frame.src = blobUrl;
    frame.onload = () => {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
      setTimeout(() => {
        frame.remove();
        URL.revokeObjectURL(blobUrl);
      }, 60_000);
    };
    document.body.appendChild(frame);
  } catch {
    window.open(url, "_blank", "noopener");
  }
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-sm text-ink-muted">{label}</p>
      <p className="mt-1 font-medium break-words text-ink">{value}</p>
    </div>
  );
}

/** Detail Cost In: nominal, termin (bila terikat termin), bukti, serta aksi ubah dan hapus. */
export function CostInDetail({
  costIn,
  termins,
  canManage,
  onEdit,
  onDelete,
  onClose,
}: {
  costIn: CostInRow;
  termins: CostInOverview["termins"];
  canManage: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const termin = terminInfo(costIn, termins);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="gap-0 p-0 sm:max-w-2xl">
        <div className="border-b border-neutral-border px-6 py-5">
          <DialogTitle className="text-xl font-semibold text-ink">Detail Cost In</DialogTitle>
          <DialogDescription className="sr-only">Rincian pemasukan beserta bukti pembayaran.</DialogDescription>
        </div>
        <div className="space-y-6 px-6 py-5">
          <div className="flex items-start justify-between gap-4 rounded-xl border border-neutral-border bg-neutral-surface px-5 py-4">
            <div className="min-w-0">
              <p className="text-sm text-ink-secondary">Nominal Diterima</p>
              <p className="mt-1 truncate text-3xl font-bold text-ink tabular-nums">{formatRupiah(Number(costIn.amount))}</p>
            </div>
            {termin && (
              <div className="flex shrink-0 flex-col items-end gap-2">
                <p className="text-sm text-ink-secondary">Status</p>
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium",
                    termin.status === "PAID" ? "bg-success-bg text-success" : termin.status === "PARTIAL" ? "bg-warning-bg text-warning" : "bg-neutral-focus text-ink-secondary",
                  )}
                >
                  <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
                  {COST_PAYMENT_STATUS_LABEL[termin.status]}
                </span>
              </div>
            )}
          </div>
          <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
            <Field label="Kategori" value={termin ? `Termin (Pembayaran ${termin.label})` : "Tanpa Termin (By Project)"} />
            <Field label="Description" value={costIn.description} />
            {termin && (
              <>
                <Field label="Nominal Termin" value={formatRupiah(termin.nominal)} />
                <Field label="Selisih" value={formatRupiah(termin.remaining)} />
              </>
            )}
            <Field label="Tanggal Diterima" value={formatLongDate(costIn.transactionDate)} />
            <Field label="Diinput oleh" value={costIn.createdBy?.name ?? "-"} />
            <Field
              label="Rekening Penerima"
              value={costIn.financeTransaction ? `${costIn.financeTransaction.account.name} (${costIn.financeTransaction.number})` : "Belum tercatat di Finance"}
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-border px-6 py-4">
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="outline" className="border-success text-success hover:bg-success-bg hover:text-success">
              <a href={costIn.proofFileUrl} target="_blank" rel="noreferrer" title={costIn.proofFileName}>
                <Eye className="size-4" />
                Lihat Bukti
              </a>
            </Button>
            <Button type="button" variant="outline" className="border-success text-success hover:bg-success-bg hover:text-success" onClick={() => printProof(costIn.proofFileUrl)}>
              <Printer className="size-4" />
              Print Bukti
            </Button>
          </div>
          {canManage && (
            <div className="flex gap-3">
              <Button type="button" variant="outline" className="border-primary-border text-primary hover:bg-primary-surface hover:text-primary" onClick={onEdit}>
                <Pencil className="size-4" />
                Edit
              </Button>
              <Button type="button" variant="outline" className="border-danger text-danger hover:bg-danger-bg hover:text-danger" onClick={onDelete}>
                <Trash2 className="size-4" />
                Delete
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
