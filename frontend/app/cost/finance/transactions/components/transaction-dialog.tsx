"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, type ReactNode } from "react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Stepper } from "@/app/projects/create/stepper";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { FormInput } from "@/components/ui/form-input";
import FormSelect from "@/components/ui/form-select";
import { FormTextarea } from "@/components/ui/form-textarea";
import { FileCard, MultiFileDropzone } from "@/components/ui/multi-file-dropzone";
import { useCostProjectList } from "@/hooks/use-cost-projects";
import { useFinanceAccountList } from "@/hooks/use-finance-accounts";
import { useFinanceExpenseCategoryList } from "@/hooks/use-finance-expense-categories";
import { type FinanceTransactionDetail, type FinanceTransactionType, useFinanceTransactionMutations } from "@/hooks/use-finance-transactions";
import { formatRupiah } from "@/lib/helper";

const STEPS = ["Informasi", "Lampiran", "Preview"] as const;
const NO_PROJECT = "__none__";
const MAX_FILES = 5;
const MAX_FILE = 10 * 1024 * 1024;
const PROOF_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

const COPY: Record<FinanceTransactionType, { title: string; subtitle: string; account: string }> = {
  INCOME: { title: "Penerimaan Uang", subtitle: "Catat penerimaan uang ke rekening kas atau bank. Saldo bertambah setelah transaksi dikonfirmasi.", account: "Rekening Penerima" },
  EXPENSE: { title: "Pengeluaran Uang", subtitle: "Catat pengeluaran uang dari rekening kas atau bank. Saldo berkurang setelah transaksi dikonfirmasi.", account: "Rekening" },
  TRANSFER: { title: "Transfer Antar Bank", subtitle: "Pindahkan saldo dari satu rekening ke rekening lain. Saldo berpindah setelah transaksi dikonfirmasi.", account: "Rekening Asal" },
};

const schema = z
  .object({
    type: z.enum(["INCOME", "EXPENSE", "TRANSFER"]),
    accountId: z.string().min(1, "Pilih rekening."),
    targetAccountId: z.string(),
    categoryId: z.string(),
    date: z.string().min(1, "Wajib diisi."),
    amount: z.union([z.literal(""), z.number()]).refine((value) => value !== "" && value > 0, "Jumlah harus lebih dari 0."),
    projectId: z.string(),
    description: z.string().trim().max(255, "Maksimal 255 karakter."),
  })
  .superRefine((values, ctx) => {
    if (values.type === "EXPENSE" && !values.categoryId) ctx.addIssue({ code: "custom", path: ["categoryId"], message: "Pilih kategori pengeluaran." });
    if (values.type === "TRANSFER") {
      if (!values.targetAccountId) ctx.addIssue({ code: "custom", path: ["targetAccountId"], message: "Pilih rekening tujuan." });
      else if (values.targetAccountId === values.accountId) ctx.addIssue({ code: "custom", path: ["targetAccountId"], message: "Harus berbeda dari rekening asal." });
      if (!values.description) ctx.addIssue({ code: "custom", path: ["description"], message: "Wajib diisi." });
    }
  });
type FormValues = z.input<typeof schema>;

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
const longDate = (value: string) => (value ? new Date(`${value}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }) : "-");

function Panel({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-neutral-border">
      <div className="border-b border-neutral-border px-5 py-4">
        <h3 className="text-base font-semibold text-primary">{title}</h3>
        {subtitle && <p className="text-sm text-primary">{subtitle}</p>}
      </div>
      <div className="px-5 py-5">{children}</div>
    </section>
  );
}

function PreviewRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-sm text-ink-muted">{label}</p>
      <div className="mt-1 font-medium break-words text-ink">{value}</div>
    </div>
  );
}

/** Wizard tambah/ubah transaksi kas & bank: informasi, lampiran bukti, lalu preview. */
export function TransactionDialog({ type, transaction, onClose }: { type: FinanceTransactionType; transaction?: FinanceTransactionDetail; onClose: () => void }) {
  const copy = COPY[type];
  const { save } = useFinanceTransactionMutations();
  const [step, setStep] = useState(0);
  const [files, setFiles] = useState<File[]>([]);
  const [filesError, setFilesError] = useState<string | null>(null);
  const accounts = useFinanceAccountList({ page: 1, limit: 100, isActive: true });
  const categories = useFinanceExpenseCategoryList({ page: 1, limit: 100, isActive: true });
  const projects = useCostProjectList({ page: 1, limit: 100 });
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      type,
      accountId: transaction?.account.id ?? "",
      targetAccountId: transaction?.targetAccount?.id ?? "",
      categoryId: transaction?.category?.id ?? "",
      date: transaction ? transaction.transactionDate.slice(0, 10) : today(),
      amount: transaction ? Number(transaction.amount) : "",
      projectId: transaction?.project?.id ?? NO_PROJECT,
      description: transaction?.description ?? "",
    },
  });
  const values = useWatch({ control: form.control });

  const accountRows = accounts.data?.data ?? [];
  const accountOptions = accountRows.map((row) => ({ value: row.id, label: `${row.code} · ${row.name} (${formatRupiah(Number(row.currentBalance))})` }));
  const account = accountRows.find((row) => row.id === values.accountId);
  const target = accountRows.find((row) => row.id === values.targetAccountId);
  const category = categories.data?.data.find((row) => row.id === values.categoryId);
  const project = projects.data?.data.find((row) => row.id === values.projectId);
  const existing = transaction?.attachments ?? [];

  const pickFiles = (next: File[]) => {
    setFiles(next);
    const bad = next.find((file) => !PROOF_TYPES.includes(file.type) || file.size > MAX_FILE);
    setFilesError(bad ? `${bad.name}: harus PDF, JPG, PNG, atau WEBP dan maksimal 10 MB.` : null);
  };

  const next = async () => {
    if (step === 0) {
      if (!(await form.trigger())) return;
      // Saldo transaksi yang sedang diubah belum mengurangi saldo (masih menunggu konfirmasi), jadi cukup dibandingkan langsung.
      if (type !== "INCOME" && account && Number(values.amount) > Number(account.currentBalance)) {
        form.setError("amount", { message: `Melebihi saldo rekening (${formatRupiah(Number(account.currentBalance))}).` });
        return;
      }
    }
    if (step === 1) {
      if (!files.length && !existing.length) return setFilesError("Lampiran wajib diunggah.");
      if (filesError) return;
    }
    setStep((current) => current + 1);
  };

  const submit = async () => {
    try {
      await save.mutateAsync({
        id: transaction?.id,
        input: {
          type,
          accountId: values.accountId!,
          targetAccountId: type === "TRANSFER" ? values.targetAccountId : null,
          categoryId: type === "EXPENSE" ? values.categoryId : null,
          projectId: type !== "TRANSFER" && values.projectId !== NO_PROJECT ? values.projectId : null,
          transactionDate: values.date!,
          amount: Number(values.amount),
          description: values.description?.trim() || null,
        },
        files,
      });
      onClose();
    } catch {
      // Pesan error ditampilkan oleh mutation; kembali ke langkah informasi agar mudah diperbaiki.
      setStep(0);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <div className="flex flex-col gap-3 border-b border-neutral-border py-5 pr-14 pl-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <DialogTitle className="text-xl font-semibold text-ink">
              {transaction ? `Edit ${transaction.number}` : type === "TRANSFER" ? copy.title : `Tambah ${copy.title}`}
            </DialogTitle>
            <DialogDescription className="sr-only">Isi informasi transaksi, unggah bukti, lalu periksa ringkasannya.</DialogDescription>
          </div>
          <Stepper current={step} steps={STEPS} className="flex-wrap text-sm" />
        </div>

        <FormProvider {...form}>
          <form onSubmit={(event) => event.preventDefault()} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6">
              {step === 0 && (
                <Panel title="Informasi Transaksi" subtitle={copy.subtitle}>
                  <div className="grid gap-x-5 gap-y-6 sm:grid-cols-2">
                    <FormSelect
                      name="accountId"
                      label={copy.account}
                      placeholder="Pilih Rekening"
                      required
                      searchable
                      filterOptionsBySearch
                      portalInsideDialog
                      isLoading={accounts.isLoading}
                      options={accountOptions}
                    />
                    {type === "EXPENSE" && (
                      <FormSelect
                        name="categoryId"
                        label="Kategori Pengeluaran"
                        placeholder="Pilih"
                        required
                        searchable
                        filterOptionsBySearch
                        portalInsideDialog
                        isLoading={categories.isLoading}
                        options={(categories.data?.data ?? []).map((row) => ({ value: row.id, label: `${row.code} · ${row.name}` }))}
                      />
                    )}
                    {type === "TRANSFER" && (
                      <FormSelect
                        name="targetAccountId"
                        label="Rekening Tujuan"
                        placeholder="Pilih"
                        required
                        searchable
                        filterOptionsBySearch
                        portalInsideDialog
                        isLoading={accounts.isLoading}
                        options={accountOptions.filter((option) => option.value !== values.accountId)}
                      />
                    )}
                    {type === "INCOME" && <div className="hidden sm:block" />}
                    <FormInput name="date" label="Tanggal Transaksi" type="date" max={today()} required />
                    <FormInput name="amount" label="Jumlah" currency placeholder="Rp 0" required />
                    {type !== "TRANSFER" && (
                      <FormSelect
                        name="projectId"
                        label="Proyek (opsional)"
                        placeholder="Pilih proyek"
                        searchable
                        filterOptionsBySearch
                        portalInsideDialog
                        isLoading={projects.isLoading}
                        options={[{ value: NO_PROJECT, label: "Non-project (operasional perusahaan)" }, ...(projects.data?.data ?? []).map((row) => ({ value: row.id, label: row.name }))]}
                      />
                    )}
                    <div className="sm:col-span-2">
                      <FormTextarea
                        name="description"
                        label="Keterangan"
                        required={type === "TRANSFER"}
                        placeholder={type === "TRANSFER" ? "Contoh : Transfer ke bank mandiri" : "e.g. Stok Bahan Baku"}
                        maxLength={255}
                      />
                    </div>
                  </div>
                  {!accounts.isLoading && accountRows.length < (type === "TRANSFER" ? 2 : 1) && (
                    <p className="mt-4 rounded-lg border border-warning-border bg-warning-bg px-4 py-3 text-sm text-warning">
                      {type === "TRANSFER" ? "Transfer membutuhkan minimal 2 rekening aktif." : "Belum ada rekening aktif."} Tambahkan di Master Rekening Kas & Bank.
                    </p>
                  )}
                </Panel>
              )}

              {step === 1 && (
                <Panel title="Lampiran" subtitle="Upload bukti transaksi (kwitansi, nota, bukti transfer, dll)">
                  {existing.length > 0 && files.length === 0 && (
                    <div className="mb-4 space-y-2">
                      <p className="text-sm text-ink-muted">Lampiran tersimpan (tetap dipakai bila tidak mengunggah file baru):</p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {existing.map((file) => (
                          <FileCard key={file.id} name={file.fileName} size={file.fileSize} type={file.fileType} href={file.fileUrl} />
                        ))}
                      </div>
                    </div>
                  )}
                  <MultiFileDropzone
                    label="Lampiran"
                    required={!existing.length}
                    accept=".pdf,image/jpeg,image/png,image/webp"
                    files={files}
                    onChange={pickFiles}
                    max={MAX_FILES}
                    hint={`PDF, JPG, PNG, atau WEBP, maksimal 10 MB per file dan ${MAX_FILES} file.${existing.length ? " File baru menggantikan semua lampiran lama." : ""}`}
                    error={filesError}
                  />
                </Panel>
              )}

              {step === 2 && (
                <div className="space-y-5">
                  <Panel title="Informasi Transaksi">
                    <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
                      <PreviewRow label="Tanggal" value={longDate(values.date ?? "")} />
                      <PreviewRow label="Keterangan" value={values.description || "-"} />
                      <PreviewRow label={copy.account} value={account ? account.name : "-"} />
                      {type === "TRANSFER" && <PreviewRow label="Rekening Tujuan" value={target ? target.name : "-"} />}
                      {type === "EXPENSE" && <PreviewRow label="Kategori Pengeluaran" value={category ? category.name : "-"} />}
                      {type !== "TRANSFER" && <PreviewRow label="Proyek" value={project?.name ?? "Non-project"} />}
                      <PreviewRow label="Jumlah" value={formatRupiah(Number(values.amount || 0))} />
                    </div>
                  </Panel>
                  <Panel title="Lampiran">
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      {files.length
                        ? files.map((file, index) => <FileCard key={`${file.name}-${index}`} name={file.name} size={file.size} type={file.type} />)
                        : existing.map((file) => <FileCard key={file.id} name={file.fileName} size={file.fileSize} type={file.fileType} href={file.fileUrl} />)}
                    </div>
                  </Panel>
                </div>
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
                {step === 0 ? "Batal" : "Kembali"}
              </Button>
              {step < STEPS.length - 1 ? (
                <Button type="button" className="h-11" onClick={next}>
                  Next
                </Button>
              ) : (
                <Button type="button" className="h-11" onClick={submit} disabled={save.isPending}>
                  {save.isPending ? "Menyimpan..." : "Simpan"}
                </Button>
              )}
            </div>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
