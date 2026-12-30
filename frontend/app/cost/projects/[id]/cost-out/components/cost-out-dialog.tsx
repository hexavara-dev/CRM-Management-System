"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, Eye, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { FormProvider, useFieldArray, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Stepper } from "@/app/projects/create/stepper";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ErrorText } from "@/components/ui/error-text";
import { FileDropzone } from "@/components/ui/file-dropzone";
import { FormInput } from "@/components/ui/form-input";
import FormSelect from "@/components/ui/form-select";
import { Skeleton } from "@/components/ui/skeleton";
import { type CostOutDetail, type CostOutSummary, useCostOutMutations, useCostOutOptions } from "@/hooks/use-cost-out";
import { useCostBudgetLabel } from "@/hooks/use-cost-projects";
import { accountOptions, useFinanceOptions } from "@/hooks/use-finance-options";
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
  wbsItemId: z.string(),
  vendorId: z.string(),
  activityName: z.string().trim().min(1, "Nama kegiatan wajib diisi.").max(150, "Maksimal 150 karakter."),
  transactionDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Pilih tanggal transaksi.")
    .refine((value) => value <= todayInJakarta(), "Tanggal tidak boleh di masa depan."),
  items: z.array(itemSchema).min(1, "Isi minimal satu item.").max(MAX_ITEMS, `Maksimal ${MAX_ITEMS} item.`),
  /** Hanya untuk Record Cost Out (tanpa pengajuan). */
  accountId: z.string(),
  categoryId: z.string(),
  paymentDate: z.string(),
});
type FormValues = z.infer<typeof schema>;

const lineTotal = (item: { unitCost?: number | ""; quantity?: string }) =>
  Math.round((typeof item.unitCost === "number" ? item.unitCost : 0) * (Number(item.quantity) || 0) * 100) / 100;


const STEPS = ["Pengajuan", "Cost Item", "Preview"] as const;
const STEP_FIELDS = [["wbsItemId", "vendorId", "activityName", "transactionDate"], ["items"]] as const;
const emptyItem = () => ({ categoryId: "", description: "", unitCost: "" as const, quantity: "1" });
const formatDate = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
const formatQuantity = (value: string) => (Number(value) || 0).toLocaleString("id-ID", { maximumFractionDigits: 3 });

function Panel({ title, subtitle, aside, children, footer }: { title: string; subtitle?: string; aside?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-xl border border-neutral-border">
      <div className="flex items-start justify-between gap-3 border-b border-neutral-border px-5 py-4">
        <div>
          <h3 className="text-lg font-semibold text-primary">{title}</h3>
          {subtitle && <p className="text-sm text-primary">{subtitle}</p>}
        </div>
        {aside}
      </div>
      <div className="p-5">{children}</div>
      {footer}
    </section>
  );
}

function TotalBar({ total }: { total: number }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-neutral-border bg-neutral-surface px-5 py-4">
      <span className="text-ink-secondary">Total Cost</span>
      <span className="text-2xl font-bold text-ink tabular-nums">{formatRupiah(total)}</span>
    </div>
  );
}

/**
 * Record / Edit Cost Out dalam 3 langkah: Pengajuan → Cost Item → Preview. Total dihitung ulang oleh server.
 * Ubah (costOut) hanya untuk Menunggu/Ditolak; nota boleh tidak diganti.
 * direct = Record Cost Out tanpa pengajuan: isi sama, ditambah pembayaran (rekening, kategori Finance, bukti bayar) dan langsung Disetujui.
 */
export function CostOutDialog({ projectId, summary, costOut, direct = false, onClose }: { projectId: string; summary: CostOutSummary; costOut?: CostOutDetail; direct?: boolean; onClose: () => void }) {
  const options = useCostOutOptions(projectId, true);
  const finance = useFinanceOptions(direct);
  const budgetLabel = useCostBudgetLabel(projectId);
  const { create, record, update } = useCostOutMutations(projectId);
  const save = costOut ? update : direct ? record : create;
  const [proof, setProof] = useState<File | null>(null);
  const [proofError, setProofError] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: {
      wbsItemId: costOut?.wbsItem?.id ?? "",
      vendorId: costOut?.vendor?.id ?? "",
      activityName: costOut?.activityName ?? "",
      transactionDate: costOut?.transactionDate ?? todayInJakarta(),
      items: costOut
        ? costOut.items.map((item) => ({ categoryId: item.category.id, description: item.description, unitCost: Number(item.unitCost), quantity: String(Number(item.quantity)) }))
        : [emptyItem()],
      accountId: "",
      categoryId: "",
      paymentDate: todayInJakarta(),
    },
  });
  const items = useFieldArray({ control: form.control, name: "items" });
  const values = useWatch({ control: form.control });
  const [nota, setNota] = useState<File | null>(null);
  const [notaError, setNotaError] = useState<string | null>(null);
  const notaPreview = useMemo(() => (nota ? URL.createObjectURL(nota) : null), [nota]);
  useEffect(
    () => () => {
      if (notaPreview) URL.revokeObjectURL(notaPreview);
    },
    [notaPreview],
  );

  const total = (values.items ?? []).reduce((sum, item) => sum + lineTotal(item ?? {}), 0);
  // Pengajuan Menunggu yang diubah sudah terhitung di "menunggu"; kembalikan nilainya agar tidak dihitung dua kali.
  const available = Number(summary.availableBudget) + (costOut?.status === "PENDING" ? Number(costOut.totalAmount) : 0);
  const overBudget = total > 0 && total > available;
  // Batas biaya dari WBS (RAB setelah margin / RAP); hanya diperiksa bila WBS sudah punya nilai.
  const availableLimit = Number(summary.availableCostLimit) + (costOut?.status === "PENDING" ? Number(costOut.totalAmount) : 0);
  const overLimit = total > 0 && Number(summary.costLimit) > 0 && total > availableLimit;
  const data = options.data;
  const missing = data && [data.categories.length === 0 && "kategori CBS proyek"].filter(Boolean);
  const checkNota = (file: File | null) => (file || !costOut ? checkCostFile(file, "Nota") : null);

  const next = async () => {
    const valid = await form.trigger([...STEP_FIELDS[step]] as (keyof FormValues)[]);
    if (step === 0) {
      const problem = checkNota(nota);
      setNotaError(problem);
      if (problem || !valid) return;
    }
    if (valid) setStep((current) => current + 1);
  };

  const submit = form.handleSubmit(
    async (formValues) => {
      const problem = checkNota(nota);
      setNotaError(problem);
      if (problem) return setStep(0);
      if (direct) {
        const proofProblem = checkCostFile(proof, "Bukti pembayaran");
        setProofError(proofProblem);
        const badDate = !/^\d{4}-\d{2}-\d{2}$/.test(formValues.paymentDate) || formValues.paymentDate > todayInJakarta();
        const missingPayment = !formValues.accountId || !formValues.categoryId || badDate;
        setPaymentError(badDate ? "Tanggal bayar wajib diisi dan tidak boleh di masa depan." : missingPayment ? "Pilih rekening pembayar dan kategori pengeluaran." : null);
        if (proofProblem || missingPayment || !proof) return;
      }
      const input = {
        wbsItemId: formValues.wbsItemId,
        vendorId: formValues.vendorId,
        activityName: formValues.activityName,
        transactionDate: formValues.transactionDate,
        items: formValues.items.map((item) => ({
          categoryId: item.categoryId,
          description: item.description,
          unitCost: item.unitCost === "" ? 0 : item.unitCost,
          quantity: Number(item.quantity),
        })),
        nota,
      };
      try {
        if (costOut) await update.mutateAsync({ id: costOut.id, ...input });
        else if (direct && proof) await record.mutateAsync({ ...input, proof, accountId: formValues.accountId, categoryId: formValues.categoryId, paymentDate: formValues.paymentDate });
        else await create.mutateAsync(input);
        onClose();
      } catch {
        // Pesan error ditampilkan oleh mutation; dialog tetap terbuka untuk diperbaiki.
      }
    },
    (errors) => setStep(errors.items ? 1 : 0),
  );

  const wbs = data?.wbsItems.find((item) => item.id === values.wbsItemId);
  const vendor = data?.vendors.find((item) => item.id === values.vendorId);
  const categoryName = (id?: string) => data?.categories.find((category) => category.id === id)?.name ?? "-";
  const notaUrl = notaPreview ?? costOut?.nota.fileUrl ?? null;
  const ready = data && !(missing && missing.length > 0);

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl">
        <div className="flex flex-col gap-3 border-b border-neutral-border py-5 pr-14 pl-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <DialogTitle className="text-xl font-semibold text-ink">{costOut ? "Edit Cost Out" : direct ? "Record Cost Out" : "Ajukan Cost Out"}</DialogTitle>
            <DialogDescription className="sr-only">Isi data pengajuan, rincian item, lalu periksa ringkasannya.</DialogDescription>
          </div>
          <Stepper current={step} steps={STEPS} className="flex-wrap text-sm" />
        </div>

        <FormProvider {...form}>
          <form onSubmit={(event) => event.preventDefault()} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
              {options.isLoading ? (
                <div className="space-y-3">
                  <Skeleton className="h-12" />
                  <Skeleton className="h-12" />
                  <Skeleton className="h-32" />
                </div>
              ) : options.isError || !data ? (
                <div className="rounded-xl border border-dashed border-neutral-border py-10 text-center text-sm text-ink-muted">
                  {errorMessage(options.error, "Gagal memuat pilihan form.")}
                  <button type="button" className="ml-1 cursor-pointer font-medium text-danger underline" onClick={() => options.refetch()}>
                    Coba lagi
                  </button>
                </div>
              ) : !ready ? (
                <div className="rounded-xl border border-dashed border-neutral-border py-10 text-center text-sm text-ink-muted">
                  Belum ada {missing?.join(", ")}. Lengkapi data tersebut terlebih dahulu sebelum mengajukan pengeluaran.
                </div>
              ) : step === 0 ? (
                <Panel title={direct ? "Record Cost Out" : "Pengajuan Cost Out"} subtitle={costOut ? "Ubah data pengajuan pengeluaran" : direct ? "Catat pengeluaran baru disini" : "Ajukan pengeluaran baru disini"}>
                  <div className="grid gap-4 md:grid-cols-2">
                    <FormSelect
                      name="wbsItemId"
                      label="WBS Item"
                      searchable
                      filterOptionsBySearch
                      portalInsideDialog
                      placeholder="Select WBS (opsional)"
                      options={data.wbsItems.map((item) => ({ value: item.id, label: `${item.code} ${item.description}` }))}
                    />
                    <FormInput name="activityName" label="Activity Name" placeholder="Input" maxLength={150} required />
                    <FormSelect
                      name="vendorId"
                      label="Vendor/Supplier"
                      searchable
                      filterOptionsBySearch
                      portalInsideDialog
                      placeholder="Select Vendor/Supplier (opsional)"
                      options={data.vendors.map((item) => ({ value: item.id, label: item.name }))}
                    />
                    <FormInput name="transactionDate" label="Transaction Date" type="date" max={todayInJakarta()} required />
                    <div className="md:col-span-2">
                      <FileDropzone
                        label="Upload Nota"
                        required={!costOut}
                        accept=".pdf,image/jpeg,image/png,image/webp"
                        file={nota}
                        currentName={costOut?.nota.fileName ?? undefined}
                        onChange={(file) => {
                          setNota(file);
                          setNotaError(file ? checkCostFile(file, "Nota") : null);
                        }}
                        hint={costOut ? "PDF, JPG, PNG, atau WEBP, maksimal 10 MB. Kosongkan bila nota tidak diganti." : "PDF, JPG, PNG, atau WEBP, maksimal 10 MB."}
                        error={notaError}
                        disabled={save.isPending}
                      />
                    </div>
                  </div>
                </Panel>
              ) : step === 1 ? (
                <Panel
                  title="Cost Items"
                  subtitle="Masukan item cost"
                  aside={
                    <Button
                      type="button"
                      variant="outline"
                      className="border-primary text-primary hover:bg-primary-surface hover:text-primary"
                      disabled={items.fields.length >= MAX_ITEMS}
                      onClick={() => items.append(emptyItem())}
                    >
                      <Plus className="size-4" />
                      Add New Item
                    </Button>
                  }
                  footer={<TotalBar total={total} />}
                >
                  <datalist id="cost-out-descriptions">
                    {data.descriptions.map((description) => (
                      <option key={description} value={description} />
                    ))}
                  </datalist>
                  <div className="space-y-3">
                    {items.fields.map((field, index) => (
                      <div key={field.id} className="grid gap-3 rounded-xl border border-neutral-border p-4 md:grid-cols-[1fr_1fr_1fr_0.6fr_auto] md:items-start">
                        <FormSelect
                          name={`items.${index}.categoryId`}
                          label="CBS Category"
                          required
                          portalInsideDialog
                          placeholder="Select CBS"
                          options={data.categories.map((category) => ({ value: category.id, label: category.name }))}
                        />
                        <FormInput name={`items.${index}.description`} label="Descriptions" list="cost-out-descriptions" placeholder="Input Descriptions" maxLength={191} required />
                        <FormInput name={`items.${index}.unitCost`} label="Unit Cost Price" currency placeholder="Rp 0" required />
                        <FormInput name={`items.${index}.quantity`} label="QTY" inputMode="decimal" placeholder="0" required />
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          aria-label={`Hapus item ${index + 1}`}
                          className="text-danger hover:bg-danger-bg hover:text-danger md:mt-6"
                          disabled={items.fields.length === 1}
                          onClick={() => items.remove(index)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                  <ErrorText>{form.formState.errors.items?.root?.message ?? form.formState.errors.items?.message}</ErrorText>
                  {overLimit && (
                    <p className="mt-3 flex items-start gap-2 rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger">
                      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                      Biaya sudah melebihi batas biaya proyek. Sisa batas biaya {formatRupiah(Math.max(availableLimit, 0))} dari {formatRupiah(Number(summary.costLimit))}
                      {Number(summary.costLimit) < Number(summary.totalRab) ? ` (${budgetLabel} setelah margin)` : ` (total ${budgetLabel})`}. Pengajuan tetap bisa dikirim.
                    </p>
                  )}
                  {overBudget && (
                    <p className="mt-3 flex items-start gap-2 rounded-lg bg-warning-bg px-3 py-2 text-sm text-warning">
                      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                      Total melebihi anggaran tersedia {formatRupiah(available)} (anggaran dikurangi pengeluaran disetujui dan yang masih menunggu). Pengajuan tetap bisa dikirim.
                    </p>
                  )}
                </Panel>
              ) : (
                <>
                  <Panel title="Pengajuan Cost Out">
                    <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                      <div>
                        <p className="text-sm text-ink-muted">WBS Item</p>
                        <p className="font-medium text-ink">{wbs ? `${wbs.code} ${wbs.description}` : "-"}</p>
                      </div>
                      <div>
                        <p className="text-sm text-ink-muted">Activity Name</p>
                        <p className="font-medium break-words text-ink">{values.activityName || "-"}</p>
                      </div>
                      <div>
                        <p className="text-sm text-ink-muted">Vendor/Supplier</p>
                        <p className="font-medium text-ink">{vendor?.name ?? "-"}</p>
                      </div>
                      <div>
                        <p className="text-sm text-ink-muted">Transaction Date</p>
                        <p className="font-medium text-ink">{values.transactionDate ? formatDate(values.transactionDate) : "-"}</p>
                      </div>
                    </div>
                    {notaUrl && (
                      <Button asChild variant="outline" className="mt-5 border-success text-success hover:bg-success-bg hover:text-success">
                        <a href={notaUrl} target="_blank" rel="noreferrer">
                          <Eye className="size-4" />
                          Lihat Nota
                        </a>
                      </Button>
                    )}
                  </Panel>
                  <Panel title="Cost Items" footer={<TotalBar total={total} />}>
                    <div className="overflow-x-auto rounded-lg border border-neutral-border">
                      <table className="w-full min-w-[600px] text-sm">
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
                          {(values.items ?? []).map((item, index) => (
                            <tr key={index} className="border-t border-neutral-border">
                              <td className="px-5 py-3 font-semibold break-words text-ink">{item?.description || "-"}</td>
                              <td className="px-3 py-3 text-ink-secondary">{categoryName(item?.categoryId)}</td>
                              <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums">{formatRupiah(typeof item?.unitCost === "number" ? item.unitCost : 0)}</td>
                              <td className="px-3 py-3 text-right tabular-nums">{formatQuantity(item?.quantity ?? "0")}</td>
                              <td className="px-5 py-3 text-right font-semibold whitespace-nowrap tabular-nums">{formatRupiah(lineTotal(item ?? {}))}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </Panel>
                  {direct && (
                    <Panel title="Pembayaran" subtitle="Langsung disetujui dan tercatat sebagai pengeluaran Finance">
                      <div className="grid gap-4 md:grid-cols-2">
                        <FormSelect
                          name="accountId"
                          label="Dibayar dari Rekening"
                          placeholder="Pilih Rekening"
                          required
                          searchable
                          filterOptionsBySearch
                          portalInsideDialog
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
                          isLoading={finance.isLoading}
                          options={(finance.data?.expenseCategories ?? []).map((row) => ({ value: row.id, label: `${row.code} · ${row.name}` }))}
                        />
                        <FormInput name="paymentDate" label="Tanggal Bayar" type="date" max={todayInJakarta()} required />
                        <div className="md:col-span-2 space-y-2">
                          <ErrorText>{paymentError}</ErrorText>
                          {finance.isError && <ErrorText>Gagal memuat rekening dan kategori.</ErrorText>}
                          {finance.data && (!finance.data.accounts.length || !finance.data.expenseCategories.length) && (
                            <p className="text-xs text-warning">Tambahkan rekening dan kategori pengeluaran aktif dulu di menu Finance.</p>
                          )}
                          <p className="text-xs text-ink-muted">Saldo rekening harus cukup.</p>
                          <FileDropzone
                            label="Bukti Pembayaran"
                            required
                            accept=".pdf,image/jpeg,image/png,image/webp"
                            file={proof}
                            onChange={(file) => {
                              setProof(file);
                              setProofError(file ? checkCostFile(file, "Bukti pembayaran") : null);
                            }}
                            hint="PDF, JPG, PNG, atau WEBP, maksimal 10 MB."
                            error={proofError}
                            disabled={save.isPending}
                          />
                        </div>
                      </div>
                    </Panel>
                  )}
                </>
              )}
            </div>

            <div className="mx-6 grid grid-cols-2 gap-4 border-t border-neutral-border py-5">
              <Button
                type="button"
                variant="outline"
                className="h-11 border-primary text-primary hover:bg-primary-surface hover:text-primary"
                disabled={save.isPending}
                onClick={() => (step === 0 ? onClose() : setStep(step - 1))}
              >
                {step === 0 ? "Cancel" : "Back"}
              </Button>
              {step < STEPS.length - 1 ? (
                <Button type="button" className="h-11" disabled={!ready} onClick={next}>
                  Next
                </Button>
              ) : (
                <Button type="button" className="h-11" disabled={save.isPending || !ready} onClick={submit}>
                  {save.isPending ? "Menyimpan..." : costOut ? (costOut.status === "REJECTED" ? "Ajukan Ulang" : "Save Change") : direct ? "Record" : "Ajukan"}
                </Button>
              )}
            </div>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
