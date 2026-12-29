"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { FormInput } from "@/components/ui/form-input";
import { type CostTerminCategory, type CostTerminRow, useCostTerminMutations } from "@/hooks/use-cost-termins";
import { formatRupiah } from "@/lib/helper";

// Sama dengan validasi backend (presentation/validation/costTermin.ts). Urutan persentase diperiksa backend.
const schema = z.object({
  category: z.enum(["TERMIN", "ADENDUM"]),
  description: z.string().trim().max(255, "Maksimal 255 karakter."),
  nominal: z.union([z.literal(""), z.number().min(0).max(999_999_999_999_999, "Nilai terlalu besar.")]),
  progressPercent: z
    .string()
    .trim()
    .refine((value) => value === "" || (/^\d{1,3}(\.\d{1,2})?$/.test(value) && Number(value) <= 100), "Isi 0–100, maksimal 2 angka di belakang koma."),
});
type FormValues = z.infer<typeof schema>;

/**
 * Persentase wajib untuk termin (bukan adendum) di proyek berbasis progress.
 * Nominal tidak boleh kurang dari pemasukan yang sudah diterima termin ini.
 */
const withPercentRule = (byProgress: boolean, received: number) =>
  schema.superRefine((value, ctx) => {
    if (received > 0 && value.nominal !== "" && value.nominal < received) {
      ctx.addIssue({ code: "custom", path: ["nominal"], message: `Tidak boleh kurang dari yang sudah diterima (${formatRupiah(received)}).` });
    }
    if (byProgress && value.category === "TERMIN" && value.progressPercent === "") {
      ctx.addIssue({ code: "custom", path: ["progressPercent"], message: "Wajib diisi untuk proyek berbasis progress." });
    }
  });

/** Tambah atau ubah termin/adendum. Persentase progress hanya untuk termin di proyek berbasis progress. */
export function TerminDialog({
  projectId,
  byProgress,
  termin,
  termins,
  onClose,
}: {
  projectId: string;
  byProgress: boolean;
  termin?: CostTerminRow;
  termins: CostTerminRow[];
  onClose: () => void;
}) {
  const { save } = useCostTerminMutations(projectId);
  const form = useForm<FormValues>({
    resolver: zodResolver(withPercentRule(byProgress, Number(termin?.received ?? 0))),
    defaultValues: {
      category: termin?.category ?? "TERMIN",
      description: termin?.description ?? "",
      nominal: termin ? Number(termin.nominal) : "",
      progressPercent: termin?.progressPercent ? String(Number(termin.progressPercent)) : "",
    },
  });
  const category = useWatch({ control: form.control, name: "category" }) as CostTerminCategory;
  const usesPercent = byProgress && category === "TERMIN";

  // Batas persentase dari termin sebelum dan sesudahnya, sebagai petunjuk.
  const sameCategory = termins.filter((row) => row.category === "TERMIN");
  const index = termin ? sameCategory.findIndex((row) => row.id === termin.id) : sameCategory.length;
  const before = sameCategory[index - 1]?.progressPercent;
  const after = termin ? sameCategory[index + 1]?.progressPercent : undefined;
  const hint = [before && `lebih dari ${Number(before)}%`, after && `kurang dari ${Number(after)}%`].filter(Boolean).join(" dan ");
  const full = !termin && Number(before) >= 100;

  const submit = form.handleSubmit(async (values) => {
    try {
      await save.mutateAsync({
        ...(termin ? { id: termin.id, category: termin.category } : { category: values.category }),
        description: values.description || null,
        nominal: values.nominal === "" ? 0 : values.nominal,
        ...(usesPercent ? { progressPercent: Number(values.progressPercent) } : {}),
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
          <DialogTitle className="text-xl font-semibold text-ink">{termin ? `Edit ${termin.label}` : "Add Termin"}</DialogTitle>
          <DialogDescription className="text-sm text-ink-muted">
            {category === "ADENDUM" ? "Adendum menambah nilai kontrak proyek." : "Termin adalah jadwal penagihan ke pemberi kerja."}
          </DialogDescription>
        </div>
        <FormProvider {...form}>
          <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
            <FormInput name="description" label="Keterangan" placeholder={category === "ADENDUM" ? "Tambahan pekerjaan pagar" : "Uang muka"} />
            <FormInput
              name="nominal"
              label="Nominal"
              currency
              placeholder="0"
              required
              helperText={Number(termin?.received ?? 0) > 0 ? `Sudah diterima ${formatRupiah(Number(termin?.received))}.` : undefined}
            />
            {usesPercent && (
              <FormInput
                name="progressPercent"
                label="Persentase Progress (%)"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                max="100"
                placeholder="30"
                required
                helperText={
                  full
                    ? "Termin terakhir sudah 100%. Perubahan nilai kontrak dicatat di tab Adendum."
                    : `Termin boleh ditagih saat progress mencapai persentase ini${hint ? ` (${hint})` : ""}.`
                }
              />
            )}
            </div>
            <div className="mx-6 grid grid-cols-2 gap-4 border-t border-neutral-border py-5">
              <Button type="button" variant="outline" className="h-11 border-primary text-primary hover:bg-primary-surface hover:text-primary" onClick={onClose} disabled={save.isPending}>
                Cancel
              </Button>
              <Button type="submit" className="h-11" disabled={save.isPending}>
                {save.isPending ? "Menyimpan..." : termin ? "Save Change" : "Save"}
              </Button>
            </div>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
