"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { FormInput } from "@/components/ui/form-input";
import FormSelect from "@/components/ui/form-select";
import { useCostProjectList } from "@/hooks/use-cost-projects";
import { type FinanceAccount, useFinanceAccountMutations } from "@/hooks/use-finance-accounts";

const NO_PROJECT = "__none__";

// Sama dengan validasi backend (presentation/validation/financeAccount.ts).
const schema = z
  .object({
    code: z
      .string()
      .trim()
      .min(1, "Wajib diisi.")
      .max(30, "Maksimal 30 karakter.")
      .regex(/^[A-Za-z0-9._-]+$/, "Hanya huruf, angka, titik, strip, dan garis bawah."),
    name: z.string().trim().min(1, "Wajib diisi.").max(150, "Maksimal 150 karakter."),
    type: z.enum(["KAS", "BANK"], { message: "Pilih jenis rekening." }),
    accountNumber: z
      .string()
      .trim()
      .max(50, "Maksimal 50 karakter.")
      .refine((value) => value === "" || /^[0-9 .-]+$/.test(value), "Hanya angka, spasi, titik, dan strip."),
    ownerName: z.string().trim().min(1, "Wajib diisi.").max(150, "Maksimal 150 karakter."),
    openingBalance: z.union([z.literal(""), z.number().min(0).max(999_999_999_999_999, "Nilai terlalu besar.")]),
    projectId: z.string(),
  })
  .refine((values) => values.type !== "BANK" || values.accountNumber !== "", { path: ["accountNumber"], message: "Wajib diisi untuk rekening bank." });
type FormValues = z.input<typeof schema>;

/** Tambah/ubah rekening kas & bank. Proyek opsional: rekening bisa khusus untuk satu proyek. */
export function AccountDialog({ account, onClose }: { account: FinanceAccount | null; onClose: () => void }) {
  const { save } = useFinanceAccountMutations();
  const projects = useCostProjectList({ page: 1, limit: 100 });
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      code: account?.code ?? "",
      name: account?.name ?? "",
      type: account?.type ?? ("" as FormValues["type"]),
      accountNumber: account?.accountNumber ?? "",
      ownerName: account?.ownerName ?? "",
      openingBalance: account ? Number(account.openingBalance) : "",
      projectId: account?.project?.id ?? NO_PROJECT,
    },
  });
  const type = useWatch({ control: form.control, name: "type" });

  const projectOptions = [
    { value: NO_PROJECT, label: "Tanpa proyek (umum)" },
    ...(projects.data?.data ?? []).map((project) => ({ value: project.id, label: project.name })),
    // Proyek tersimpan tetap tampil walau tidak masuk 100 proyek pertama.
    ...(account?.project && !projects.data?.data.some((project) => project.id === account.project?.id) ? [{ value: account.project.id, label: account.project.name }] : []),
  ];

  const submit = form.handleSubmit(async (values) => {
    try {
      await save.mutateAsync({
        ...(account ? { id: account.id } : {}),
        code: values.code,
        name: values.name,
        type: values.type,
        accountNumber: values.type === "BANK" ? values.accountNumber : null,
        ownerName: values.ownerName,
        openingBalance: values.openingBalance === "" ? 0 : values.openingBalance,
        projectId: values.projectId === NO_PROJECT ? null : values.projectId,
      });
      onClose();
    } catch {
      // Pesan error ditampilkan oleh mutation; dialog tetap terbuka untuk diperbaiki.
    }
  });

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <div className="border-b border-neutral-border px-6 py-5">
          <DialogTitle className="text-xl font-semibold text-ink">{account ? "Edit Rekening" : "Tambah Rekening"}</DialogTitle>
          <DialogDescription className="sr-only">Isi kode, nama, jenis, pemilik, saldo awal, dan proyek rekening.</DialogDescription>
        </div>
        <FormProvider {...form}>
          <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-6">
              <div className="grid gap-x-5 gap-y-6 sm:grid-cols-2">
                <FormInput name="code" label="Kode" placeholder="e.g. 11920" maxLength={30} required />
                <FormInput name="name" label="Nama Kas & Bank" placeholder="e.g. Kas Kecil BNI" maxLength={150} required />
                <FormSelect
                  name="type"
                  label="Jenis"
                  placeholder="Pilih jenis"
                  required
                  portalInsideDialog
                  options={[
                    { value: "KAS", label: "Kas" },
                    { value: "BANK", label: "Bank" },
                  ]}
                />
                {type === "BANK" ? (
                  <FormInput name="accountNumber" label="No Rekening" placeholder="e.g. 1234567890" inputMode="numeric" maxLength={50} required />
                ) : (
                  <div className="hidden sm:block" />
                )}
                <FormInput name="ownerName" label="Nama Pemilik" placeholder="e.g. Operasional Kantor" maxLength={150} required />
                <FormInput
                  name="openingBalance"
                  label="Saldo Awal"
                  currency
                  placeholder="e.g. 1.000.000"
                  disabled={account?.hasTransactions}
                  helperText={account?.hasTransactions ? "Terkunci karena rekening sudah dipakai transaksi." : undefined}
                />
              </div>
              <div className="space-y-1.5">
              <FormSelect
                name="projectId"
                label="Proyek (opsional)"
                placeholder="Pilih proyek"
                options={projectOptions}
                isLoading={projects.isLoading}
                disabled={account?.hasTransactions}
                searchable
                filterOptionsBySearch
                portalInsideDialog
              />
              {account?.hasTransactions && <p className="text-xs text-ink-muted">Terkunci karena rekening sudah dipakai transaksi.</p>}
              </div>
            </div>
            <div className="mx-6 grid grid-cols-2 gap-4 border-t border-neutral-border py-5">
              <Button type="button" variant="outline" className="h-11 border-primary text-primary hover:bg-primary-surface hover:text-primary" onClick={onClose} disabled={save.isPending}>
                Cancel
              </Button>
              <Button type="submit" className="h-11" disabled={save.isPending}>
                {save.isPending ? "Menyimpan..." : account ? "Save Change" : "Save"}
              </Button>
            </div>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
