"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { FormProvider, useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ErrorText } from "@/components/ui/error-text";
import { FileDropzone } from "@/components/ui/file-dropzone";
import { FormInput } from "@/components/ui/form-input";
import { Input } from "@/components/ui/input";
import { LabelText } from "@/components/ui/label-text";
import { type CostAddendumRow, useCostAddendumMutations } from "@/hooks/use-cost-addendums";
import { todayInJakarta } from "../../cost-in/components/cost-in-dialog";

const DOCUMENT_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
const MAX_CHANGES = 20;

// Sama dengan validasi backend (presentation/validation/costAddendum.ts).
const schema = z.object({
  number: z.string().trim().min(1, "Nomor adendum wajib diisi.").max(50, "Maksimal 50 karakter."),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal wajib diisi."),
  changes: z
    .array(z.object({ text: z.string().trim().max(255, "Maksimal 255 karakter.") }))
    .refine((list) => list.some((item) => item.text), "Isi minimal satu perubahan."),
  contractValue: z.union([z.literal(""), z.number().gt(0, "Nilai kontrak harus lebih dari 0.").max(999_999_999_999_999, "Nilai terlalu besar.")]),
});
type FormValues = z.infer<typeof schema>;

/** Tambah atau ubah adendum. Nilai kontrak = total nilai kontrak setelah adendum ini. */
export function AddendumDialog({ projectId, addendum, nextNumber, onClose }: { projectId: string; addendum?: CostAddendumRow; nextNumber: string; onClose: () => void }) {
  const { save } = useCostAddendumMutations(projectId);
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      number: addendum?.number ?? nextNumber,
      date: addendum?.date ?? todayInJakarta(),
      changes: (addendum?.changes.length ? addendum.changes : [""]).map((text) => ({ text })),
      contractValue: addendum ? Number(addendum.contractValue) : "",
    },
  });
  const changes = useFieldArray({ control: form.control, name: "changes" });
  const [document, setDocument] = useState<File | null>(null);
  const [documentError, setDocumentError] = useState<string | null>(null);
  /** Dokumen tersimpan yang dihapus tanpa pengganti. */
  const [removeStored, setRemoveStored] = useState(false);

  const checkDocument = (file: File | null) => {
    if (!file) return null;
    if (!DOCUMENT_TYPES.includes(file.type)) return "Dokumen harus PDF, JPG, PNG, atau WEBP.";
    if (file.size > MAX_DOCUMENT_BYTES) return "Ukuran dokumen maksimal 10 MB.";
    return null;
  };

  const submit = form.handleSubmit(async (values) => {
    const problem = checkDocument(document);
    setDocumentError(problem);
    if (problem || values.contractValue === "") return;
    try {
      await save.mutateAsync({
        ...(addendum ? { id: addendum.id } : {}),
        number: values.number.trim(),
        date: values.date,
        changes: values.changes.map((item) => item.text.trim()).filter(Boolean),
        contractValue: values.contractValue.toFixed(2),
        document,
        removeDocument: Boolean(addendum?.document && removeStored && !document),
      });
      onClose();
    } catch {
      // Pesan error ditampilkan oleh mutation; dialog tetap terbuka untuk diperbaiki.
    }
  });

  const listError = form.formState.errors.changes?.root?.message ?? form.formState.errors.changes?.message;
  const stored = addendum?.document && !removeStored ? addendum.document.name : undefined;
  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <div className="border-b border-neutral-border px-6 py-5">
          <DialogTitle className="text-xl font-semibold text-ink">{addendum ? "Edit Adendum" : "Add Adendum"}</DialogTitle>
          <DialogDescription className="text-sm text-ink-muted">Catat perubahan kontrak beserta nilai kontrak setelah adendum ini.</DialogDescription>
        </div>
        <FormProvider {...form}>
          <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormInput name="number" label="Nomor Adendum" placeholder="ADD-001" required />
                <FormInput name="date" label="Tanggal" type="date" required />
              </div>

              <div>
                <LabelText>
                  Perubahan<span className="ml-1 text-destructive">*</span>
                </LabelText>
                <div className="mt-1.5 space-y-2">
                  {changes.fields.map((field, index) => (
                    <div key={field.id} className="flex items-center gap-2">
                      <span className="w-4 shrink-0 text-center text-ink-muted">•</span>
                      <Input
                        {...form.register(`changes.${index}.text`)}
                        placeholder={index === 0 ? "Penambahan area pekerjaan" : "Perubahan lainnya"}
                        aria-label={`Perubahan ${index + 1}`}
                        aria-invalid={!!form.formState.errors.changes?.[index]?.text}
                        className="h-9"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Hapus perubahan ${index + 1}`}
                        disabled={changes.fields.length === 1}
                        className="text-danger hover:text-danger"
                        onClick={() => changes.remove(index)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  ))}
                </div>
                {changes.fields.length < MAX_CHANGES && (
                  <Button type="button" variant="ghost" size="sm" className="mt-1 text-primary" onClick={() => changes.append({ text: "" })}>
                    <Plus className="size-4" /> Tambah poin
                  </Button>
                )}
                {listError && <ErrorText>{listError}</ErrorText>}
              </div>

              <FormInput
                name="contractValue"
                label="Nilai Kontrak"
                currency
                placeholder="0"
                required
                helperText="Total nilai kontrak setelah adendum ini, bukan selisihnya."
              />

              <div>
                <FileDropzone
                  label="Dokumen"
                  accept=".pdf,image/jpeg,image/png,image/webp"
                  file={document}
                  currentName={stored}
                  onChange={(file) => {
                    setDocument(file);
                    setDocumentError(checkDocument(file));
                  }}
                  hint="PDF, JPG, PNG, atau WEBP, maksimal 10 MB."
                  error={documentError}
                  disabled={save.isPending}
                />
                {stored && !document && (
                  <button type="button" className="mt-1 cursor-pointer text-xs font-medium text-danger hover:underline" onClick={() => setRemoveStored(true)}>
                    Hapus dokumen tersimpan
                  </button>
                )}
              </div>
            </div>
            <div className="mx-6 grid grid-cols-2 gap-4 border-t border-neutral-border py-5">
              <Button type="button" variant="outline" className="h-11 border-primary text-primary hover:bg-primary-surface hover:text-primary" onClick={onClose} disabled={save.isPending}>
                Cancel
              </Button>
              <Button type="submit" className="h-11" disabled={save.isPending}>
                {save.isPending ? "Menyimpan..." : addendum ? "Save Change" : "Save"}
              </Button>
            </div>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
