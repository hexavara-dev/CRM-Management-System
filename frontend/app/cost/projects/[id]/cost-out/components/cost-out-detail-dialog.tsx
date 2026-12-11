"use client";

import { isAxiosError } from "axios";
import { FileText } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ErrorText } from "@/components/ui/error-text";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { type CostOutDetail, useCostOutDetail, useCostOutMutations } from "@/hooks/use-cost-out";
import { errorMessage } from "@/hooks/use-projects";
import { formatRupiah } from "@/lib/helper";
import { checkCostFile } from "./cost-out-dialog";
import { CostOutStatusBadge } from "./cost-out-status";

const formatDate = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
const formatDateTime = (value: string) => new Date(value).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const formatQuantity = (value: string) => Number(value).toLocaleString("id-ID", { maximumFractionDigits: 3 });

function FileLink({ file, fallback }: { file: { fileName: string | null; fileUrl: string } | null; fallback: string }) {
  if (!file) return <span className="text-ink-subtle">{fallback}</span>;
  return (
    <a href={file.fileUrl} target="_blank" rel="noreferrer" title={file.fileName ?? undefined} className="inline-flex max-w-full items-center gap-1 font-medium text-[#1570EF] hover:underline">
      <FileText className="size-3.5 shrink-0" />
      <span className="truncate">{file.fileName || "Lihat file"}</span>
    </a>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-ink-muted">{label}</p>
      <div className="text-sm break-words text-ink">{children}</div>
    </div>
  );
}

/** Detail pengeluaran beserta aksi Proses / Setujui / Tolak / Hapus sesuai hak dan status. */
export function CostOutDetailDialog({ projectId, costOutId, onClose }: { projectId: string; costOutId: string; onClose: () => void }) {
  const detail = useCostOutDetail(projectId, costOutId);
  const { process, approve, reject, remove } = useCostOutMutations(projectId);
  const [mode, setMode] = useState<"view" | "approve" | "reject">("view");
  const [proof, setProof] = useState<File | null>(null);
  const [proofError, setProofError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const busy = process.isPending || approve.isPending || reject.isPending || remove.isPending;
  const data: CostOutDetail | undefined = detail.data;
  const notFound = isAxiosError(detail.error) && detail.error.response?.status === 404;

  const onApprove = async () => {
    const problem = checkCostFile(proof, "Bukti pembayaran");
    setProofError(problem);
    if (problem || !proof) return;
    try {
      await approve.mutateAsync({ id: costOutId, proof });
      setMode("view");
    } catch {
      // Pesan error ditampilkan oleh mutation.
    }
  };
  const onReject = async () => {
    const text = reason.trim();
    if (!text) return setReasonError("Alasan penolakan wajib diisi.");
    if (text.length > 1000) return setReasonError("Maksimal 1000 karakter.");
    setReasonError(null);
    try {
      await reject.mutateAsync({ id: costOutId, reason: text });
      setMode("view");
    } catch {
      // Pesan error ditampilkan oleh mutation.
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            {data?.activityName ?? "Detail Pengeluaran"}
            {data && <CostOutStatusBadge status={data.status} />}
          </DialogTitle>
          <DialogDescription>{data ? `${data.wbsItem.code ?? ""} ${data.wbsItem.description}`.trim() : "Memuat detail pengeluaran"}</DialogDescription>
        </DialogHeader>

        {detail.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-20" />
            <Skeleton className="h-32" />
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
          <div className="space-y-4">
            <div className="grid gap-3 rounded-lg border border-neutral-border p-3 sm:grid-cols-3">
              <Field label="Tanggal transaksi">{formatDate(data.transactionDate)}</Field>
              <Field label="Vendor">{data.vendor.name}</Field>
              <Field label="Total">
                <span className="font-semibold tabular-nums">{formatRupiah(Number(data.totalAmount))}</span>
              </Field>
              <Field label="Diajukan oleh">
                {data.submittedBy?.name ?? "-"}
                <p className="text-xs text-ink-subtle">{formatDateTime(data.createdAt)}</p>
              </Field>
              <Field label={data.status === "REJECTED" ? "Ditolak oleh" : data.status === "APPROVED" ? "Disetujui oleh" : "Diperiksa oleh"}>
                {data.reviewedBy?.name ?? "-"}
                {data.reviewedAt && <p className="text-xs text-ink-subtle">{formatDateTime(data.reviewedAt)}</p>}
              </Field>
              <Field label="Nota">
                <FileLink file={data.nota} fallback="-" />
              </Field>
              <Field label="Bukti pembayaran">
                <FileLink file={data.paymentProof} fallback="Belum ada" />
              </Field>
            </div>
            {data.status === "REJECTED" && data.rejectionReason && (
              <div className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-pressed">
                <span className="font-medium">Alasan penolakan:</span> {data.rejectionReason}
              </div>
            )}

            <div className="overflow-x-auto rounded-xl border border-neutral-border">
              <Table className="min-w-[600px]">
                <TableHeader>
                  <TableRow className="bg-neutral-surface">
                    <TableHead>Kategori</TableHead>
                    <TableHead>Keterangan</TableHead>
                    <TableHead className="text-right">Harga Satuan</TableHead>
                    <TableHead className="text-right">Jumlah</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="whitespace-nowrap">{item.category.name}</TableCell>
                      <TableCell className="break-words">{item.description}</TableCell>
                      <TableCell className="text-right whitespace-nowrap tabular-nums">{formatRupiah(Number(item.unitCost))}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatQuantity(item.quantity)}</TableCell>
                      <TableCell className="text-right whitespace-nowrap tabular-nums">{formatRupiah(Number(item.total))}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell colSpan={4} className="font-medium">
                      Total
                    </TableCell>
                    <TableCell className="text-right font-semibold whitespace-nowrap tabular-nums">{formatRupiah(Number(data.totalAmount))}</TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            </div>

            {mode === "approve" && (
              <div className="space-y-1.5 rounded-lg border border-neutral-border p-3">
                <Label htmlFor="costOutProof">
                  Bukti Pembayaran<span className="text-danger">*</span>
                </Label>
                <Input
                  id="costOutProof"
                  type="file"
                  accept=".pdf,image/jpeg,image/png,image/webp"
                  onChange={(event) => {
                    const file = event.target.files?.[0] ?? null;
                    setProof(file);
                    setProofError(file ? checkCostFile(file, "Bukti pembayaran") : null);
                  }}
                />
                {proofError ? <ErrorText>{proofError}</ErrorText> : <p className="text-xs text-ink-tertiary">PDF, JPG, PNG, atau WEBP, maksimal 10 MB.</p>}
              </div>
            )}
            {mode === "reject" && (
              <div className="space-y-1.5 rounded-lg border border-neutral-border p-3">
                <Label htmlFor="costOutReason">
                  Alasan Penolakan<span className="text-danger">*</span>
                </Label>
                <Textarea id="costOutReason" value={reason} maxLength={1000} onChange={(event) => setReason(event.target.value)} placeholder="Nota tidak terbaca" />
                <ErrorText>{reasonError}</ErrorText>
              </div>
            )}
          </div>
        )}

        {data && (
          <DialogFooter className="gap-2 sm:justify-between">
            <div>
              {data.canDelete && mode === "view" && (
                <Button type="button" variant="outline" className="text-danger hover:text-danger" disabled={busy} onClick={() => setDeleting(true)}>
                  Hapus Pengajuan
                </Button>
              )}
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              {mode !== "view" ? (
                <>
                  <Button type="button" variant="outline" disabled={busy} onClick={() => setMode("view")}>
                    Batal
                  </Button>
                  {mode === "approve" ? (
                    <Button type="button" disabled={busy} onClick={onApprove} className="bg-success text-white hover:bg-success-hover">
                      {approve.isPending ? "Menyimpan..." : "Konfirmasi Setujui"}
                    </Button>
                  ) : (
                    <Button type="button" disabled={busy} onClick={onReject} className="bg-danger text-white hover:bg-danger-hover">
                      {reject.isPending ? "Menyimpan..." : "Konfirmasi Tolak"}
                    </Button>
                  )}
                </>
              ) : data.canReview ? (
                <>
                  <Button type="button" variant="outline" className="text-danger hover:text-danger" disabled={busy} onClick={() => setMode("reject")}>
                    Tolak
                  </Button>
                  {data.status === "PENDING" && (
                    <Button type="button" variant="outline" disabled={busy} onClick={() => process.mutate(costOutId)}>
                      {process.isPending ? "Memproses..." : "Proses"}
                    </Button>
                  )}
                  <Button type="button" disabled={busy} onClick={() => setMode("approve")} className="bg-success text-white hover:bg-success-hover">
                    Setujui
                  </Button>
                </>
              ) : (
                <Button type="button" variant="outline" onClick={onClose}>
                  Tutup
                </Button>
              )}
            </div>
          </DialogFooter>
        )}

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
          title="Hapus Pengajuan"
          description={data ? `Hapus pengajuan "${data.activityName}" sebesar ${formatRupiah(Number(data.totalAmount))}? Rincian item dan notanya ikut terhapus.` : ""}
          confirmLabel="Hapus"
          loading={remove.isPending}
        />
      </DialogContent>
    </Dialog>
  );
}
