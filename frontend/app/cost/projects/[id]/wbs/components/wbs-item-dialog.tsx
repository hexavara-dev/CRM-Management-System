"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle } from "lucide-react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormInput } from "@/components/ui/form-input";
import { COST_CATEGORY_TYPE_LABEL } from "@/hooks/use-cost-master";
import { type CostWbsCategory, type CostWbsRow, useCostWbsMutations } from "@/hooks/use-cost-wbs";
import { formatRupiah } from "@/lib/helper";

// Sama dengan validasi backend (presentation/validation/costWbs.ts).
const schema = z.object({
  description: z.string().trim().min(1, "Wajib diisi.").max(500, "Maksimal 500 karakter."),
  volume: z
    .string()
    .trim()
    .refine((value) => value === "" || /^\d{1,12}(\.\d{1,3})?$/.test(value), "Angka tidak negatif, maksimal 3 angka di belakang koma."),
  unit: z.string().trim().max(20, "Maksimal 20 karakter."),
  costs: z.record(z.string(), z.union([z.literal(""), z.number().min(0).max(999_999_999_999_999, "Nilai terlalu besar.")])),
});
type FormValues = z.infer<typeof schema>;

export type WbsDialogState =
  | { mode: "create"; parent: CostWbsRow | null }
  | { mode: "edit"; row: CostWbsRow };

/** Tambah pekerjaan utama/sub-pekerjaan atau ubah pekerjaan. Harga per kategori hanya untuk pekerjaan paling bawah. */
export function WbsItemDialog({
  projectId,
  state,
  categories,
  onClose,
}: {
  projectId: string;
  state: WbsDialogState;
  categories: CostWbsCategory[];
  onClose: () => void;
}) {
  const { save } = useCostWbsMutations(projectId);
  const row = state.mode === "edit" ? state.row : undefined;
  const parent = state.mode === "create" ? state.parent : null;
  // Pekerjaan baru selalu leaf; saat ubah, hanya leaf yang punya volume dan biaya.
  const isLeaf = row ? row.isLeaf : true;
  const parentLosesCosts = Boolean(parent?.isLeaf && (Number(parent.total) > 0 || Number(parent.volume) > 0));

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      description: row?.description ?? "",
      volume: row && Number(row.volume) > 0 ? String(Number(row.volume)) : "",
      unit: row?.unit ?? "",
      costs: Object.fromEntries(
        categories.map((category) => {
          const cost = row?.costs.find((item) => item.categoryId === category.id);
          return [category.id, cost ? Number(cost.unitCost) : ""];
        }),
      ),
    },
  });
  const [volumeText, costValues] = useWatch({ control: form.control, name: ["volume", "costs"] });
  const volume = Number(volumeText) || 0;
  const lines = categories.map((category) => {
    const unitCost = Number(costValues?.[category.id] || 0);
    return { category, total: category.costType === "BORONGAN" ? unitCost : unitCost * volume };
  });
  const previewTotal = lines.reduce((sum, line) => sum + line.total, 0);

  const submit = form.handleSubmit(async (values) => {
    const leafFields = isLeaf
      ? {
          volume: values.volume === "" ? 0 : Number(values.volume),
          unit: values.unit || null,
          costs: Object.entries(values.costs)
            .filter(([, unitCost]) => unitCost !== "" && unitCost > 0)
            .map(([categoryId, unitCost]) => ({ categoryId, unitCost: unitCost as number })),
        }
      : {};
    try {
      await save.mutateAsync({
        ...(row ? { id: row.id } : { parentId: parent?.id ?? null }),
        description: values.description,
        ...leafFields,
      });
      onClose();
    } catch {
      // Pesan error ditampilkan oleh mutation; dialog tetap terbuka untuk diperbaiki.
    }
  });

  const title = row ? `Ubah Pekerjaan ${row.code}` : parent ? `Tambah Sub-pekerjaan ${parent.code}` : "Tambah Pekerjaan Utama";

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {parent ? `Di bawah "${parent.description}".` : isLeaf ? "Isi volume dan harga per kategori CBS." : "Pekerjaan induk: totalnya dihitung dari sub-pekerjaan."}
          </DialogDescription>
        </DialogHeader>
        {parentLosesCosts && (
          <div className="flex gap-2 rounded-lg border border-[#F5C26B] bg-[#FFF8EB] p-3 text-sm text-[#8A5A00]">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>
              &quot;{parent?.description}&quot; akan menjadi pekerjaan induk. Volume dan harga yang sudah diisi di sana ({formatRupiah(Number(parent?.total ?? 0))})
              akan dihapus.
            </span>
          </div>
        )}
        <FormProvider {...form}>
          <form onSubmit={submit} className="grid gap-4">
            <FormInput name="description" label="Uraian Pekerjaan" placeholder="Galian tanah pondasi" required />
            {isLeaf && (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormInput name="volume" label="Volume" type="number" inputMode="decimal" step="0.001" min="0" placeholder="0" />
                  <FormInput name="unit" label="Satuan" placeholder="m3, m2, unit, ls" />
                </div>
                {categories.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-neutral-border p-4 text-center text-sm text-ink-muted">
                    Proyek belum memiliki kategori CBS. Pilih kategori di halaman detail proyek untuk mengisi harga.
                  </p>
                ) : (
                  <div className="space-y-3 rounded-lg border border-neutral-border p-3">
                    <p className="text-sm font-medium text-ink">Harga per Kategori CBS</p>
                    {lines.map(({ category, total }) => (
                      <div key={category.id} className="grid items-end gap-2 sm:grid-cols-[1fr_auto]">
                        <FormInput
                          name={`costs.${category.id}`}
                          label={`${category.name} · ${category.costType === "BORONGAN" ? "nilai borongan" : "harga satuan"}`}
                          currency
                          placeholder="0"
                        />
                        <span className="pb-2 text-right text-xs text-ink-muted tabular-nums sm:w-36">
                          {category.costType === "PER_ITEM" ? `× ${volume.toLocaleString("id-ID")} = ` : `${COST_CATEGORY_TYPE_LABEL.BORONGAN}: `}
                          {formatRupiah(total)}
                        </span>
                      </div>
                    ))}
                    <div className="flex items-center justify-between border-t border-neutral-border pt-2 text-sm">
                      <span className="text-ink-muted">Total pekerjaan</span>
                      <span className="font-semibold text-ink tabular-nums">{formatRupiah(previewTotal)}</span>
                    </div>
                  </div>
                )}
              </>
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
