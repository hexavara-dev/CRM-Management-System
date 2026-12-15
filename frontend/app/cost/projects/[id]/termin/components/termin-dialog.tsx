"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormInput } from "@/components/ui/form-input";
import FormSelect from "@/components/ui/form-select";
import { COST_TERMIN_CATEGORY_LABEL, type CostTerminCategory, type CostTerminRow, useCostTerminMutations } from "@/hooks/use-cost-termins";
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

const CATEGORY_OPTIONS = Object.entries(COST_TERMIN_CATEGORY_LABEL).map(([value, label]) => ({ value, label }));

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

  const label = COST_TERMIN_CATEGORY_LABEL[category];
  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{termin ? `Ubah ${termin.label}` : `Tambah ${label}`}</DialogTitle>
          <DialogDescription>
            {category === "ADENDUM" ? "Adendum menambah nilai kontrak proyek." : "Termin adalah jadwal penagihan ke pemberi kerja."}
          </DialogDescription>
        </DialogHeader>
        <FormProvider {...form}>
          <form onSubmit={submit} className="grid gap-4">
            {!termin && <FormSelect name="category" label="Kategori" options={CATEGORY_OPTIONS} placeholder="Pilih kategori" />}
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
                    ? "Termin terakhir sudah 100%. Tagihan tambahan dicatat sebagai Adendum."
                    : `Termin boleh ditagih saat progress mencapai persentase ini${hint ? ` (${hint})` : ""}.`
                }
              />
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
                Batal
              </Button>
              <Button type="submit" disabled={save.isPending} className="bg-primary text-white hover:bg-primary-hover">
                {save.isPending ? "Menyimpan..." : "Simpan"}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
