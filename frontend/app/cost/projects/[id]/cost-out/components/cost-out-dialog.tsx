"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { FormProvider, useFieldArray, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ErrorText } from "@/components/ui/error-text";
import { FormInput } from "@/components/ui/form-input";
import FormSelect from "@/components/ui/form-select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { type CostOutSummary, useCostOutMutations, useCostOutOptions } from "@/hooks/use-cost-out";
import { errorMessage } from "@/hooks/use-projects";
import { formatRupiah } from "@/lib/helper";
import { todayInJakarta } from "../../cost-in/components/cost-in-dialog";

const FILE_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_ITEMS = 100;

/** Nota atau bukti pembayaran: PDF/JPG/PNG/WEBP maksimal 10 MB (sama dengan backend). */
export function checkCostFile(file: File | null, label: string) {
  if (!file) return `${label} wajib diunggah.`;
  if (!FILE_TYPES.includes(file.type)) return `${label} harus PDF, JPG, PNG, atau WEBP.`;
  if (file.size > MAX_FILE_BYTES) return `Ukuran ${label.toLowerCase()} maksimal 10 MB.`;
  return null;
}

const decimals = (value: number, places: number) => Number.isInteger(Math.round(value * 10 ** places * 1e6) / 1e6);

// Sama dengan validasi backend (presentation/validation/costOut.ts).
const itemSchema = z.object({
  categoryId: z.string().min(1, "Pilih kategori."),
  description: z.string().trim().min(1, "Wajib diisi.").max(191, "Maksimal 191 karakter."),
  unitCost: z
    .union([z.literal(""), z.number()])
    .refine((value) => value !== "" && value >= 0, "Wajib diisi.")
    .refine((value) => value === "" || decimals(value, 2), "Maksimal 2 desimal."),
  quantity: z
    .string()
    .trim()
    .refine((value) => /^\d+(\.\d{1,3})?$/.test(value) && Number(value) > 0, "Lebih dari 0, maks. 3 desimal."),
});
const schema = z.object({
  wbsItemId: z.string().min(1, "Pilih pekerjaan WBS."),
  vendorId: z.string().min(1, "Pilih vendor."),
  activityName: z.string().trim().min(1, "Nama kegiatan wajib diisi.").max(150, "Maksimal 150 karakter."),
  transactionDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Pilih tanggal transaksi.")
    .refine((value) => value <= todayInJakarta(), "Tanggal tidak boleh di masa depan."),
  items: z.array(itemSchema).min(1, "Isi minimal satu item.").max(MAX_ITEMS, `Maksimal ${MAX_ITEMS} item.`),
});
type FormValues = z.infer<typeof schema>;

const lineTotal = (item: { unitCost?: number | ""; quantity?: string }) =>
  Math.round((typeof item.unitCost === "number" ? item.unitCost : 0) * (Number(item.quantity) || 0) * 100) / 100;

/** Ajukan pengeluaran: pekerjaan WBS, vendor, rincian item, dan nota. Total dihitung ulang oleh server. */
export function CostOutDialog({ projectId, summary, onClose }: { projectId: string; summary: CostOutSummary; onClose: () => void }) {
  const options = useCostOutOptions(projectId, true);
  const { create } = useCostOutMutations(projectId);
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      wbsItemId: "",
      vendorId: "",
      activityName: "",
      transactionDate: todayInJakarta(),
      items: [{ categoryId: "", description: "", unitCost: "", quantity: "1" }],
    },
  });
  const items = useFieldArray({ control: form.control, name: "items" });
  const watched = useWatch({ control: form.control, name: "items" });
  const [nota, setNota] = useState<File | null>(null);
  const [notaError, setNotaError] = useState<string | null>(null);

  const total = (watched ?? []).reduce((sum, item) => sum + lineTotal(item), 0);
  const available = Number(summary.availableBudget);
  const overBudget = total > 0 && total > available;
  const data = options.data;
  const missing = data && [data.wbsItems.length === 0 && "pekerjaan WBS", data.vendors.length === 0 && "vendor aktif", data.categories.length === 0 && "kategori CBS proyek"].filter(Boolean);

  const submit = form.handleSubmit(
    async (values) => {
      const problem = checkCostFile(nota, "Nota");
      setNotaError(problem);
      if (problem || !nota) return;
      try {
        await create.mutateAsync({
          wbsItemId: values.wbsItemId,
          vendorId: values.vendorId,
          activityName: values.activityName,
          transactionDate: values.transactionDate,
          items: values.items.map((item) => ({
            categoryId: item.categoryId,
            description: item.description,
            unitCost: item.unitCost === "" ? 0 : item.unitCost,
            quantity: Number(item.quantity),
          })),
          nota,
        });
        onClose();
      } catch {
        // Pesan error ditampilkan oleh mutation; dialog tetap terbuka untuk diperbaiki.
      }
    },
    () => setNotaError(checkCostFile(nota, "Nota")),
  );

  return (
    <Dialog open onOpenChange={(open) => !open && !create.isPending && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Ajukan Pengeluaran</DialogTitle>
          <DialogDescription>Pengeluaran dihitung sebagai biaya aktual setelah disetujui.</DialogDescription>
        </DialogHeader>
        {options.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
            <Skeleton className="h-32" />
          </div>
        ) : options.isError || !data ? (
          <div className="rounded-xl border border-dashed border-neutral-border py-10 text-center text-sm text-ink-muted">
            {errorMessage(options.error, "Gagal memuat pilihan form.")}
            <button type="button" className="ml-1 cursor-pointer font-medium text-danger underline" onClick={() => options.refetch()}>
              Coba lagi
            </button>
          </div>
        ) : missing && missing.length > 0 ? (
          <div className="rounded-xl border border-dashed border-neutral-border py-10 text-center text-sm text-ink-muted">
            Belum ada {missing.join(", ")}. Lengkapi data tersebut terlebih dahulu sebelum mengajukan pengeluaran.
          </div>
        ) : (
          <FormProvider {...form}>
            <form onSubmit={submit} className="grid gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormSelect
                  name="wbsItemId"
                  label="Pekerjaan WBS"
                  required
                  searchable
                  filterOptionsBySearch
                  portalInsideDialog
                  placeholder="Pilih pekerjaan"
                  options={data.wbsItems.map((item) => ({ value: item.id, label: `${item.code} ${item.description}` }))}
                />
                <FormSelect
                  name="vendorId"
                  label="Vendor"
                  required
                  searchable
                  filterOptionsBySearch
                  portalInsideDialog
                  placeholder="Pilih vendor"
                  options={data.vendors.map((vendor) => ({ value: vendor.id, label: vendor.name }))}
                />
                <FormInput name="activityName" label="Nama Kegiatan" placeholder="Pembelian semen" maxLength={150} required />
                <FormInput name="transactionDate" label="Tanggal Transaksi" type="date" max={todayInJakarta()} required />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>
                    Rincian Item<span className="text-danger">*</span>
                  </Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={items.fields.length >= MAX_ITEMS}
                    onClick={() => items.append({ categoryId: "", description: "", unitCost: "", quantity: "1" })}
                  >
                    <Plus className="size-4" />
                    Tambah Item
                  </Button>
                </div>
                <datalist id="cost-out-descriptions">
                  {data.descriptions.map((description) => (
                    <option key={description} value={description} />
                  ))}
                </datalist>
                <div className="space-y-3">
                  {items.fields.map((field, index) => (
                    <div key={field.id} className="grid gap-3 rounded-lg border border-neutral-border p-3 sm:grid-cols-[1.2fr_1.6fr_1.2fr_0.8fr_auto] sm:items-start">
                      <FormSelect
                        name={`items.${index}.categoryId`}
                        label="Kategori"
                        portalInsideDialog
                        placeholder="Pilih"
                        options={data.categories.map((category) => ({ value: category.id, label: category.name }))}
                      />
                      <FormInput name={`items.${index}.description`} label="Keterangan" list="cost-out-descriptions" placeholder="Semen 50 kg" maxLength={191} />
                      <FormInput name={`items.${index}.unitCost`} label="Harga Satuan" currency placeholder="0" />
                      <FormInput name={`items.${index}.quantity`} label="Jumlah" inputMode="decimal" placeholder="1" />
                      <div className="flex items-end justify-between gap-2 sm:h-full sm:flex-col sm:items-end sm:justify-between">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Hapus item ${index + 1}`}
                          className="text-danger hover:text-danger sm:mt-6"
                          disabled={items.fields.length === 1}
                          onClick={() => items.remove(index)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                        <span className="text-sm font-medium whitespace-nowrap text-ink tabular-nums">{formatRupiah(lineTotal(watched?.[index] ?? {}))}</span>
                      </div>
                    </div>
                  ))}
                </div>
                <ErrorText>{form.formState.errors.items?.root?.message ?? form.formState.errors.items?.message}</ErrorText>
                <div className="flex items-center justify-between rounded-lg bg-neutral-surface px-3 py-2 text-sm">
                  <span className="font-medium text-ink-secondary">Total</span>
                  <span className="text-base font-semibold text-ink tabular-nums">{formatRupiah(total)}</span>
                </div>
                {overBudget && (
                  <p className="flex items-start gap-2 rounded-lg bg-warning-bg px-3 py-2 text-sm text-warning">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                    Total melebihi anggaran tersedia {formatRupiah(available)} (anggaran dikurangi pengeluaran disetujui dan yang masih menunggu). Pengajuan tetap bisa dikirim.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="costOutNota">
                  Nota<span className="text-danger">*</span>
                </Label>
                <Input
                  id="costOutNota"
                  type="file"
                  accept=".pdf,image/jpeg,image/png,image/webp"
                  onChange={(event) => {
                    const file = event.target.files?.[0] ?? null;
                    setNota(file);
                    setNotaError(file ? checkCostFile(file, "Nota") : null);
                  }}
                />
                {notaError ? <ErrorText>{notaError}</ErrorText> : <p className="text-xs text-ink-tertiary">PDF, JPG, PNG, atau WEBP, maksimal 10 MB.</p>}
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose} disabled={create.isPending}>
                  Batal
                </Button>
                <Button type="submit" disabled={create.isPending} className="bg-primary text-white hover:bg-primary-hover">
                  {create.isPending ? "Mengirim..." : "Ajukan"}
                </Button>
              </DialogFooter>
            </form>
          </FormProvider>
        )}
      </DialogContent>
    </Dialog>
  );
}
