"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ErrorText } from "@/components/ui/error-text";
import { FormInput } from "@/components/ui/form-input";
import FormSelect from "@/components/ui/form-select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type CostInOverview, useCostInMutations } from "@/hooks/use-cost-in";
import { COST_TERMIN_CATEGORY_LABEL, type CostTerminCategory } from "@/hooks/use-cost-termins";
import { formatRupiah } from "@/lib/helper";

const PROOF_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const MAX_PROOF_BYTES = 10 * 1024 * 1024;

/** Tanggal hari ini (YYYY-MM-DD) waktu Indonesia bagian barat, sama dengan batas di backend. */
export const todayInJakarta = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

// Sama dengan validasi backend (presentation/validation/costIn.ts). Batas sisa tagihan diperiksa per kategori.
const schemaFor = (outstanding: Record<CostTerminCategory, number>) =>
  z
    .object({
      category: z.enum(["TERMIN", "ADENDUM"]),
      transactionDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Pilih tanggal transaksi.")
        .refine((value) => value <= todayInJakarta(), "Tanggal tidak boleh di masa depan."),
      description: z.string().trim().min(1, "Keterangan wajib diisi.").max(255, "Maksimal 255 karakter."),
      amount: z.union([z.literal(""), z.number()]),
    })
    .superRefine((value, ctx) => {
      const limit = outstanding[value.category];
      if (value.amount === "" || value.amount <= 0) {
        ctx.addIssue({ code: "custom", path: ["amount"], message: "Nominal harus lebih dari 0." });
      } else if (value.amount > limit) {
        ctx.addIssue({ code: "custom", path: ["amount"], message: `Melebihi sisa tagihan ${formatRupiah(limit)}.` });
      }
    });
type FormValues = z.infer<ReturnType<typeof schemaFor>>;

const CATEGORY_OPTIONS = Object.entries(COST_TERMIN_CATEGORY_LABEL).map(([value, label]) => ({ value, label }));

/** Pratinjau pembagian nominal ke termin yang belum lunas, berurutan (sama dengan backend). */
function previewSplit(amount: number, termins: CostInOverview["termins"]) {
  let left = Math.round(amount * 100);
  const parts: { label: string; amount: number }[] = [];
  for (const termin of termins) {
    if (left <= 0) break;
    const remaining = Math.round(Number(termin.remaining) * 100);
    if (remaining <= 0) continue;
    const part = Math.min(left, remaining);
    parts.push({ label: termin.label, amount: part / 100 });
    left -= part;
  }
  return parts;
}

/** Catat pemasukan dengan bukti; nominal dibagi otomatis ke termin kategori yang dipilih. */
export function CostInDialog({ projectId, data, onClose }: { projectId: string; data: CostInOverview; onClose: () => void }) {
  const { create } = useCostInMutations(projectId);
  const outstanding = { TERMIN: Number(data.summary.outstanding.TERMIN), ADENDUM: Number(data.summary.outstanding.ADENDUM) };
  const form = useForm<FormValues>({
    resolver: zodResolver(schemaFor(outstanding)),
    defaultValues: { category: outstanding.TERMIN > 0 || outstanding.ADENDUM <= 0 ? "TERMIN" : "ADENDUM", transactionDate: todayInJakarta(), description: "", amount: "" },
  });
  const [proof, setProof] = useState<File | null>(null);
  const [proofError, setProofError] = useState<string | null>(null);
  const category = useWatch({ control: form.control, name: "category" }) as CostTerminCategory;
  const amount = useWatch({ control: form.control, name: "amount" });
  const termins = data.termins.filter((termin) => termin.category === category);
  const parts = typeof amount === "number" && amount > 0 ? previewSplit(Math.min(amount, outstanding[category]), termins) : [];

  const checkProof = (file: File | null) => {
    if (!file) return "Bukti wajib diunggah.";
    if (!PROOF_TYPES.includes(file.type)) return "Bukti harus PDF, JPG, PNG, atau WEBP.";
    if (file.size > MAX_PROOF_BYTES) return "Ukuran bukti maksimal 10 MB.";
    return null;
  };

  const submit = form.handleSubmit(async (values) => {
    const problem = checkProof(proof);
    setProofError(problem);
    if (problem || !proof || values.amount === "") return;
    try {
      await create.mutateAsync({
        category: values.category,
        transactionDate: values.transactionDate,
        description: values.description,
        amount: values.amount.toFixed(2),
        proof,
      });
      onClose();
    } catch {
      // Pesan error ditampilkan oleh mutation; dialog tetap terbuka untuk diperbaiki.
    }
  }, () => setProofError(checkProof(proof)));

  const label = COST_TERMIN_CATEGORY_LABEL[category];
  return (
    <Dialog open onOpenChange={(open) => !open && !create.isPending && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Catat Pemasukan</DialogTitle>
          <DialogDescription>Nominal dibagi otomatis ke {label.toLowerCase()} yang belum lunas, mulai dari yang paling awal.</DialogDescription>
        </DialogHeader>
        <FormProvider {...form}>
          <form onSubmit={submit} className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormSelect name="category" label="Kategori" options={CATEGORY_OPTIONS} placeholder="Pilih kategori" />
              <FormInput name="transactionDate" label="Tanggal Transaksi" type="date" max={todayInJakarta()} required />
            </div>
            <FormInput name="description" label="Keterangan" placeholder="Pembayaran termin 1" maxLength={255} required />
            <FormInput
              name="amount"
              label="Nominal"
              currency
              placeholder="0"
              required
              helperText={
                termins.length === 0
                  ? `Belum ada ${label.toLowerCase()} di proyek ini.`
                  : `Sisa tagihan ${label.toLowerCase()}: ${formatRupiah(outstanding[category])}`
              }
            />
            {parts.length > 0 && (
              <div className="rounded-lg border border-neutral-border bg-neutral-surface p-3 text-sm">
                <p className="mb-1.5 font-medium text-ink">Pembagian ke termin</p>
                <ul className="space-y-1">
                  {parts.map((part) => (
                    <li key={part.label} className="flex justify-between gap-3 text-ink-secondary">
                      <span>{part.label}</span>
                      <span className="tabular-nums">{formatRupiah(part.amount)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="costInProof">
                Bukti Pembayaran<span className="text-danger">*</span>
              </Label>
              <Input
                id="costInProof"
                type="file"
                accept=".pdf,image/jpeg,image/png,image/webp"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  setProof(file);
                  setProofError(file ? checkProof(file) : null);
                }}
              />
              {proofError ? <ErrorText>{proofError}</ErrorText> : <p className="text-xs text-ink-tertiary">PDF, JPG, PNG, atau WEBP, maksimal 10 MB.</p>}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose} disabled={create.isPending}>
                Batal
              </Button>
              <Button type="submit" disabled={create.isPending || termins.length === 0} className="bg-primary text-white hover:bg-primary-hover">
                {create.isPending ? "Menyimpan..." : "Simpan"}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
