"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { FileDropzone } from "@/components/ui/file-dropzone";
import { FormInput } from "@/components/ui/form-input";
import FormSelect from "@/components/ui/form-select";
import { type CostInOverview, type CostInRow, useCostInMutations } from "@/hooks/use-cost-in";
import { accountOptions, useFinanceOptions } from "@/hooks/use-finance-options";
import { formatRupiah } from "@/lib/helper";

const PROOF_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const MAX_PROOF_BYTES = 10 * 1024 * 1024;
const MAX_MONEY = 999_999_999_999_999;

/** Tanggal hari ini (YYYY-MM-DD) waktu Indonesia bagian barat, sama dengan batas di backend. */
export const todayInJakarta = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

/** Sama dengan validasi backend (presentation/validation/costIn.ts). limit: sisa tagihan termin tujuan (null = flexible). */
const schemaFor = (limit: number | null) =>
  z
    .object({
      transactionDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Pilih tanggal.")
        .refine((value) => value <= todayInJakarta(), "Tanggal tidak boleh di masa depan."),
      description: z.string().trim().min(1, "Description wajib diisi.").max(255, "Maksimal 255 karakter."),
      amount: z.union([z.literal(""), z.number()]),
      accountId: z.string().min(1, "Pilih rekening penerima."),
    })
    .superRefine((value, ctx) => {
      if (value.amount === "" || value.amount <= 0) {
        ctx.addIssue({ code: "custom", path: ["amount"], message: "Nominal harus lebih dari 0." });
      } else if (value.amount > MAX_MONEY) {
        ctx.addIssue({ code: "custom", path: ["amount"], message: "Nominal terlalu besar." });
      } else if (limit !== null && value.amount > limit) {
        ctx.addIssue({ code: "custom", path: ["amount"], message: `Melebihi sisa tagihan termin ${formatRupiah(limit)}.` });
      }
    });
type FormValues = z.infer<ReturnType<typeof schemaFor>>;

/**
 * Termin tujuan: saat ubah tetap termin asal; saat tambah termin pertama yang belum lunas.
 * Sisa tagihan saat ubah tidak menghitung pemasukan ini sendiri (sama dengan backend).
 */
function targetTermin(data: CostInOverview, costIn?: CostInRow) {
  if (!data.project.isTerminByProgress) return null;
  const own = costIn?.allocations.length === 1 ? costIn.allocations[0] : undefined;
  const termin = own ? data.termins.find((row) => row.id === own.terminId) : data.termins.find((row) => Number(row.remaining) > 0);
  if (!termin) return undefined;
  return { ...termin, limit: Number(termin.remaining) + (own ? Number(own.amount) : 0) };
}

/** Tambah / ubah Cost In. Proyek terikat termin otomatis masuk ke termin tujuan; proyek flexible langsung ke proyek. */
export function CostInDialog({ projectId, data, costIn, onClose }: { projectId: string; data: CostInOverview; costIn?: CostInRow; onClose: () => void }) {
  const { create, update } = useCostInMutations(projectId);
  const save = costIn ? update : create;
  const termin = targetTermin(data, costIn);
  const finance = useFinanceOptions(true);
  const accounts = accountOptions(finance.data, projectId);
  const form = useForm<FormValues>({
    resolver: zodResolver(schemaFor(termin ? termin.limit : null)),
    defaultValues: {
      transactionDate: costIn?.transactionDate ?? todayInJakarta(),
      description: costIn?.description ?? "",
      amount: costIn ? Number(costIn.amount) : "",
      accountId: costIn?.financeTransaction?.account.id ?? "",
    },
  });
  const [proof, setProof] = useState<File | null>(null);
  const [proofError, setProofError] = useState<string | null>(null);

  const checkProof = (file: File | null) => {
    if (!file) return costIn ? null : "Bukti transfer wajib diunggah.";
    if (!PROOF_TYPES.includes(file.type)) return "Bukti harus PDF, JPG, PNG, atau WEBP.";
    if (file.size > MAX_PROOF_BYTES) return "Ukuran bukti maksimal 10 MB.";
    return null;
  };

  const submit = form.handleSubmit(
    async (values) => {
      const problem = checkProof(proof);
      setProofError(problem);
      if (problem || values.amount === "" || termin === undefined) return;
      const input = {
        terminId: termin?.id ?? null,
        transactionDate: values.transactionDate,
        description: values.description.trim(),
        amount: values.amount.toFixed(2),
        accountId: values.accountId,
        proof,
      };
      try {
        if (costIn) await update.mutateAsync({ id: costIn.id, ...input });
        else await create.mutateAsync(input);
        onClose();
      } catch {
        // Pesan error ditampilkan oleh mutation; dialog tetap terbuka untuk diperbaiki.
      }
    },
    () => setProofError(checkProof(proof)),
  );

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <div className="border-b border-neutral-border px-6 py-5">
          <DialogTitle className="text-xl font-semibold text-ink">{costIn ? "Edit Cost In" : "Add Cost In"}</DialogTitle>
          <DialogDescription className="sr-only">Isi tanggal, description, nominal, dan bukti transfer pemasukan.</DialogDescription>
        </div>
        <FormProvider {...form}>
          <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
              {termin && (
                <div className="flex items-center justify-between gap-4 rounded-xl border border-success-border bg-success-bg/50 px-5 py-4">
                  <p className="text-sm text-ink-secondary">
                    Cost In ini akan ditambahkan di <span className="font-semibold text-ink">{termin.label.toLowerCase()}</span>
                  </p>
                  <div className="shrink-0 text-right">
                    <p className="text-xs text-ink-secondary">Nominal {termin.label.toLowerCase()}</p>
                    <p className="text-lg font-semibold text-primary tabular-nums">{formatRupiah(Number(termin.nominal))}</p>
                  </div>
                </div>
              )}
              {termin === undefined && (
                <p className="rounded-xl border border-warning-border bg-warning-bg px-5 py-4 text-sm text-warning">Semua termin sudah lunas, tidak ada termin yang bisa menerima pemasukan.</p>
              )}
              <FormInput name="transactionDate" label="Date" type="date" max={todayInJakarta()} required />
              <FormInput name="description" label="Description" placeholder="Input Description" maxLength={255} required />
              <FormInput
                name="amount"
                label="Nominal"
                currency
                placeholder="e.g. 50.000.000"
                required
                helperText={termin ? `Sisa tagihan ${termin.label.toLowerCase()}: ${formatRupiah(termin.limit)}` : undefined}
              />
              <div className="space-y-1.5">
                <FormSelect
                  name="accountId"
                  label="Rekening Penerima"
                  placeholder="Pilih Rekening"
                  required
                  searchable
                  filterOptionsBySearch
                  portalInsideDialog
                  isLoading={finance.isLoading}
                  options={accounts}
                />
                <p className="text-xs text-ink-muted">
                  {finance.isError
                    ? "Gagal memuat rekening."
                    : !finance.isLoading && accounts.length === 0
                      ? "Belum ada rekening aktif. Tambahkan dulu di Finance › Rekening Kas & Bank."
                      : costIn && !costIn.financeTransaction
                        ? "Pemasukan lama: setelah disimpan akan tercatat sebagai penerimaan di rekening ini."
                        : "Otomatis tercatat sebagai penerimaan Finance yang sudah dikonfirmasi."}
                </p>
              </div>
              <FileDropzone
                label="Bukti Transfer"
                required={!costIn}
                accept=".pdf,image/jpeg,image/png,image/webp"
                file={proof}
                currentName={costIn?.proofFileName}
                onChange={(file) => {
                  setProof(file);
                  setProofError(file ? checkProof(file) : null);
                }}
                hint={costIn ? "PDF, JPG, PNG, atau WEBP, maksimal 10 MB. Kosongkan bila bukti tidak diganti." : "PDF, JPG, PNG, atau WEBP, maksimal 10 MB."}
                error={proofError}
                disabled={save.isPending}
              />
            </div>
            <div className="mx-6 grid grid-cols-2 gap-4 border-t border-neutral-border py-5">
              <Button type="button" variant="outline" className="h-11 border-primary text-primary hover:bg-primary-surface hover:text-primary" onClick={onClose} disabled={save.isPending}>
                Cancel
              </Button>
              <Button type="submit" className="h-11" disabled={save.isPending || termin === undefined}>
                {save.isPending ? "Menyimpan..." : costIn ? "Save Change" : "Save"}
              </Button>
            </div>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
