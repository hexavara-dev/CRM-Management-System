"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { FormProvider, useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { FormInput } from "@/components/ui/form-input";
import { FormTextarea } from "@/components/ui/form-textarea";
import { type FinanceExpenseCategory, useFinanceExpenseCategoryMutations } from "@/hooks/use-finance-expense-categories";

// Sama dengan validasi backend (presentation/validation/financeExpenseCategory.ts).
const schema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "Wajib diisi.")
    .max(30, "Maksimal 30 karakter.")
    .regex(/^[A-Za-z0-9._-]+$/, "Hanya huruf, angka, titik, strip, dan garis bawah."),
  name: z.string().trim().min(1, "Wajib diisi.").max(150, "Maksimal 150 karakter."),
  description: z.string().trim().max(500, "Maksimal 500 karakter."),
});
type FormValues = z.infer<typeof schema>;

/** Tambah/ubah kategori pengeluaran. */
export function CategoryDialog({ category, onClose }: { category: FinanceExpenseCategory | null; onClose: () => void }) {
  const { save } = useFinanceExpenseCategoryMutations();
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { code: category?.code ?? "", name: category?.name ?? "", description: category?.description ?? "" },
  });

  const submit = form.handleSubmit(async (values) => {
    try {
      await save.mutateAsync({ ...(category ? { id: category.id } : {}), code: values.code, name: values.name, description: values.description || null });
      onClose();
    } catch {
      // Pesan error ditampilkan oleh mutation; dialog tetap terbuka untuk diperbaiki.
    }
  });

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <div className="border-b border-neutral-border px-6 py-5">
          <DialogTitle className="text-xl font-semibold text-ink">{category ? "Edit Kategori" : "Tambah Kategori"}</DialogTitle>
          <DialogDescription className="sr-only">Isi kode, nama, dan deskripsi kategori pengeluaran.</DialogDescription>
        </div>
        <FormProvider {...form}>
          <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-6">
              <div className="grid gap-x-5 gap-y-6 sm:grid-cols-2">
                <FormInput name="code" label="Kode" placeholder="e.g. 11920" maxLength={30} required />
                <FormInput name="name" label="Nama Kategori" placeholder="e.g. Operasional Kendaraan" maxLength={150} required />
              </div>
              <FormTextarea name="description" label="Deskripsi" placeholder="e.g. Pihak Operasional" maxLength={500} />
            </div>
            <div className="mx-6 grid grid-cols-2 gap-4 border-t border-neutral-border py-5">
              <Button type="button" variant="outline" className="h-11 border-primary text-primary hover:bg-primary-surface hover:text-primary" onClick={onClose} disabled={save.isPending}>
                Cancel
              </Button>
              <Button type="submit" className="h-11" disabled={save.isPending}>
                {save.isPending ? "Menyimpan..." : category ? "Save Change" : "Save"}
              </Button>
            </div>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
