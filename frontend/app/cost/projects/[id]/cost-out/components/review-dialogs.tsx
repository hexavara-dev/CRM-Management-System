"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ErrorText } from "@/components/ui/error-text";
import { FileDropzone } from "@/components/ui/file-dropzone";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useCostOutMutations } from "@/hooks/use-cost-out";
import { formatRupiah } from "@/lib/helper";
import { checkCostFile } from "./cost-out-dialog";

type Target = { id: string; activityName: string; totalAmount: string };

function Shell({ title, description, busy, onClose, children, footer }: { title: string; description: string; busy: boolean; onClose: () => void; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="gap-0 p-0 sm:max-w-lg">
        <div className="border-b border-neutral-border px-6 py-5">
          <DialogTitle className="text-lg font-semibold text-ink">{title}</DialogTitle>
          <DialogDescription className="mt-1 text-sm text-ink-muted">{description}</DialogDescription>
        </div>
        <div className="space-y-2 px-6 py-5">{children}</div>
        <div className="mx-6 grid grid-cols-2 gap-3 border-t border-neutral-border py-5">{footer}</div>
      </DialogContent>
    </Dialog>
  );
}

/** Setujui pengajuan: bukti pembayaran wajib diunggah (sama dengan backend). */
export function ApproveCostOutDialog({ projectId, target, onClose, onDone }: { projectId: string; target: Target; onClose: () => void; onDone?: () => void }) {
  const { approve } = useCostOutMutations(projectId);
  const [proof, setProof] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    const problem = checkCostFile(proof, "Bukti pembayaran");
    setError(problem);
    if (problem || !proof) return;
    try {
      await approve.mutateAsync({ id: target.id, proof });
      onClose();
      onDone?.();
    } catch {
      // Pesan error ditampilkan oleh mutation.
    }
  };
  return (
    <Shell
      title="Approve Cost Out"
      description={`${target.activityName} · ${formatRupiah(Number(target.totalAmount))}. Unggah bukti pembayaran untuk menyetujui.`}
      busy={approve.isPending}
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="outline" className="h-11 border-primary text-primary hover:bg-primary-surface hover:text-primary" disabled={approve.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" className="h-11 bg-success text-white hover:bg-success-hover" disabled={approve.isPending} onClick={submit}>
            {approve.isPending ? "Menyimpan..." : "Approve"}
          </Button>
        </>
      }
    >
      <FileDropzone
        label="Bukti Pembayaran"
        required
        accept=".pdf,image/jpeg,image/png,image/webp"
        file={proof}
        onChange={(file) => {
          setProof(file);
          setError(file ? checkCostFile(file, "Bukti pembayaran") : null);
        }}
        hint="PDF, JPG, PNG, atau WEBP, maksimal 10 MB."
        error={error}
        disabled={approve.isPending}
      />
    </Shell>
  );
}

/** Tolak pengajuan: alasan wajib agar pengaju tahu apa yang perlu diperbaiki. */
export function RejectCostOutDialog({ projectId, target, onClose, onDone }: { projectId: string; target: Target; onClose: () => void; onDone?: () => void }) {
  const { reject } = useCostOutMutations(projectId);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    const text = reason.trim();
    if (!text) return setError("Alasan penolakan wajib diisi.");
    if (text.length > 1000) return setError("Maksimal 1000 karakter.");
    setError(null);
    try {
      await reject.mutateAsync({ id: target.id, reason: text });
      onClose();
      onDone?.();
    } catch {
      // Pesan error ditampilkan oleh mutation.
    }
  };
  return (
    <Shell
      title="Reject Cost Out"
      description={`${target.activityName} · ${formatRupiah(Number(target.totalAmount))}. Pengaju bisa memperbaiki lalu mengajukan ulang.`}
      busy={reject.isPending}
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="outline" className="h-11 border-primary text-primary hover:bg-primary-surface hover:text-primary" disabled={reject.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" className="h-11 bg-danger text-white hover:bg-danger-hover" disabled={reject.isPending} onClick={submit}>
            {reject.isPending ? "Menyimpan..." : "Reject"}
          </Button>
        </>
      }
    >
      <Label htmlFor="costOutReason">
        Alasan Penolakan<span className="ml-1 text-destructive">*</span>
      </Label>
      <Textarea id="costOutReason" value={reason} maxLength={1000} rows={4} onChange={(event) => setReason(event.target.value)} placeholder="Contoh: nota tidak terbaca" />
      <ErrorText>{error}</ErrorText>
    </Shell>
  );
}
