"use client";

import { TriangleAlert } from "lucide-react";
import { useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ErrorText } from "@/components/ui/error-text";
import { FileDropzone } from "@/components/ui/file-dropzone";
import FormSelect from "@/components/ui/form-select";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { type CostOutSummary, useCostOutMutations } from "@/hooks/use-cost-out";
import { accountOptions, useFinanceOptions } from "@/hooks/use-finance-options";
import { formatRupiah } from "@/lib/helper";
import { FormInput } from "@/components/ui/form-input";
import { todayInJakarta } from "../../cost-in/components/cost-in-dialog";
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

/**
 * Setujui pengajuan: rekening pembayar, kategori pengeluaran Finance, dan bukti pembayaran wajib (sama dengan backend).
 * Persetujuan otomatis tercatat sebagai pengeluaran Finance yang sudah dikonfirmasi.
 */
export function ApproveCostOutDialog({
  projectId,
  target,
  summary,
  onClose,
  onDone,
}: {
  projectId: string;
  target: Target;
  /** Ringkasan proyek untuk peringatan batas biaya; tanpa ini peringatan tidak ditampilkan. */
  summary?: CostOutSummary;
  onClose: () => void;
  onDone?: () => void;
}) {
  const { approve } = useCostOutMutations(projectId);
  const finance = useFinanceOptions(true);
  const form = useForm<{ accountId: string; categoryId: string; paymentDate: string }>({ defaultValues: { accountId: "", categoryId: "", paymentDate: todayInJakarta() } });
  const [proof, setProof] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const costLimit = Number(summary?.costLimit ?? 0);
  const afterApprove = Number(summary?.approved ?? 0) + Number(target.totalAmount);
  const overLimit = !!summary && costLimit > 0 && afterApprove > costLimit;
  const submit = async () => {
    const problem = checkCostFile(proof, "Bukti pembayaran");
    setError(problem);
    const valid = await form.trigger();
    if (problem || !proof || !valid) return;
    const { accountId, categoryId, paymentDate } = form.getValues();
    try {
      await approve.mutateAsync({ id: target.id, proof, accountId, categoryId, paymentDate });
      onClose();
      onDone?.();
    } catch {
      // Pesan error ditampilkan oleh mutation.
    }
  };
  return (
    <Shell
      title="Approve Cost Out"
      description={`${target.activityName} · ${formatRupiah(Number(target.totalAmount))}. Pilih rekening pembayar dan unggah bukti pembayaran untuk menyetujui.`}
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
      {overLimit && (
        <p role="alert" className="mb-3 flex items-start gap-2 rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          <span>
            Setelah disetujui, biaya aktual menjadi {formatRupiah(afterApprove)} dan melebihi batas biaya {formatRupiah(costLimit)} sebesar{" "}
            {formatRupiah(afterApprove - costLimit)}. Persetujuan tetap bisa dilanjutkan.
          </span>
        </p>
      )}
      <FormProvider {...form}>
        <div className="space-y-4 pb-3">
          <FormSelect
            name="accountId"
            label="Dibayar dari Rekening"
            placeholder="Pilih Rekening"
            required
            searchable
            filterOptionsBySearch
            portalInsideDialog
            validation={{ required: "Pilih rekening pembayar." }}
            isLoading={finance.isLoading}
            options={accountOptions(finance.data, projectId)}
          />
          <FormSelect
            name="categoryId"
            label="Kategori Pengeluaran"
            placeholder="Pilih Kategori"
            required
            searchable
            filterOptionsBySearch
            portalInsideDialog
            validation={{ required: "Pilih kategori pengeluaran." }}
            isLoading={finance.isLoading}
            options={(finance.data?.expenseCategories ?? []).map((row) => ({ value: row.id, label: `${row.code} · ${row.name}` }))}
          />
          <FormInput
            name="paymentDate"
            label="Tanggal Bayar"
            type="date"
            max={todayInJakarta()}
            required
            validation={{ required: "Pilih tanggal bayar.", validate: (value: string) => value <= todayInJakarta() || "Tanggal bayar tidak boleh di masa depan." }}
          />
          {finance.isError && <ErrorText>Gagal memuat rekening dan kategori.</ErrorText>}
          {finance.data && (!finance.data.accounts.length || !finance.data.expenseCategories.length) && (
            <p className="text-xs text-warning">Tambahkan rekening dan kategori pengeluaran aktif dulu di menu Finance.</p>
          )}
          <p className="text-xs text-ink-muted">Saldo rekening harus cukup. Persetujuan otomatis tercatat sebagai pengeluaran Finance.</p>
        </div>
      </FormProvider>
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
