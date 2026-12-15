"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle } from "lucide-react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormInput } from "@/components/ui/form-input";
import { COST_CATEGORY_TYPE_LABEL } from "@/hooks/use-cost-master";
import {
  type CostWbsCategory,
  type CostWbsRow,
  useCostWbsMutations,
} from "@/hooks/use-cost-wbs";
import { formatRupiah } from "@/lib/helper";

// Sama dengan validasi backend (presentation/validation/costWbs.ts).
const schema = z.object({
  description: z
    .string()
    .trim()
    .min(1, "Wajib diisi.")
    .max(500, "Maksimal 500 karakter."),
  volume: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || /^\d{1,12}(\.\d{1,3})?$/.test(value),
      "Angka tidak negatif, maksimal 3 angka di belakang koma.",
    ),
  unit: z.string().trim().max(20, "Maksimal 20 karakter."),
  costs: z.record(
    z.string(),
    z.union([
      z.literal(""),
      z.number().min(0).max(999_999_999_999_999, "Nilai terlalu besar."),
    ]),
  ),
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
  const parentLosesCosts = Boolean(
    parent?.isLeaf && (Number(parent.total) > 0 || Number(parent.volume) > 0),
  );

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      description: row?.description ?? "",
      volume: row && Number(row.volume) > 0 ? String(Number(row.volume)) : "",
      unit: row?.unit ?? "",
      costs: Object.fromEntries(
        categories.map((category) => {
          const cost = row?.costs.find(
            (item) => item.categoryId === category.id,
          );
          return [category.id, cost ? Number(cost.unitCost) : ""];
        }),
      ),
    },
  });
  const [volumeText, costValues] = useWatch({
    control: form.control,
    name: ["volume", "costs"],
  });
  const volume = Number(volumeText) || 0;
  const lines = categories.map((category) => {
    const unitCost = Number(costValues?.[category.id] || 0);
    return {
      category,
      total: category.costType === "BORONGAN" ? unitCost : unitCost * volume,
    };
  });
  const previewTotal = lines.reduce((sum, line) => sum + line.total, 0);

  const submit = form.handleSubmit(async (values) => {
    const leafFields = isLeaf
      ? {
          volume: values.volume === "" ? 0 : Number(values.volume),
          unit: values.unit || null,
          costs: Object.entries(values.costs)
            .filter(([, unitCost]) => unitCost !== "" && unitCost > 0)
            .map(([categoryId, unitCost]) => ({
              categoryId,
              unitCost: unitCost as number,
            })),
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

  const title = row
    ? `Ubah Pekerjaan ${row.code}`
    : parent
      ? `Tambah Sub-pekerjaan ${parent.code}`
      : "Tambah Parent";

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
        <div className="border-b border-neutral-border px-6 py-5">
          <DialogTitle className="text-xl font-semibold text-ink">
            {title}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {isLeaf
              ? "Isi nama pekerjaan, volume, dan harga per kategori CBS."
              : "Pekerjaan induk: totalnya dihitung dari sub-pekerjaan."}
          </DialogDescription>
        </div>
        <FormProvider {...form}>
          <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-6">
              {parent && (
                <div className="rounded-xl border border-primary-border bg-primary-surface/60 px-5 py-4 text-sm text-ink-secondary">
                  Sub-pekerjaan ini akan ditambahkan di bawah{" "}
                  <span className="font-semibold text-ink">
                    {parent.code} {parent.description}
                  </span>
                </div>
              )}
              {row && !isLeaf && (
                <div className="rounded-xl border border-primary-border bg-primary-surface/60 px-5 py-4 text-sm text-ink-secondary">
                  Pekerjaan induk: volume dan harga dihitung dari
                  sub-pekerjaannya.
                </div>
              )}
              {parentLosesCosts && (
                <div className="flex gap-2 rounded-xl border border-warning-border bg-warning-bg px-5 py-4 text-sm text-warning">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <span>
                    &quot;{parent?.description}&quot; akan menjadi pekerjaan
                    induk. Volume dan harga yang sudah diisi di sana (
                    {formatRupiah(Number(parent?.total ?? 0))}) akan dihapus.
                  </span>
                </div>
              )}
              <FormInput
                name="description"
                label="Nama Pekerjaan"
                placeholder="e.g. Pekerjaan Persiapan"
                maxLength={500}
                required
              />
              {isLeaf && (
                <>
                  <div className="grid gap-x-5 gap-y-6 sm:grid-cols-2">
                    <FormInput
                      name="volume"
                      label="Volume"
                      type="number"
                      inputMode="decimal"
                      step="0.001"
                      min="0"
                      placeholder="0"
                    />
                    <FormInput
                      name="unit"
                      label="Satuan"
                      placeholder="m3, m2, unit, ls"
                      maxLength={20}
                    />
                  </div>
                  {categories.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-neutral-border px-5 py-4 text-center text-sm text-ink-muted">
                      Proyek belum memiliki kategori CBS. Pekerjaan tetap bisa
                      disimpan; harga diisi setelah kategori dipilih di detail
                      proyek.
                    </p>
                  ) : (
                    <div className="space-y-5 rounded-xl border border-neutral-border p-5">
                      <p className="text-sm font-semibold text-ink">
                        Harga per Kategori CBS
                      </p>
                      <div className="grid gap-x-5 gap-y-6 sm:grid-cols-2">
                        {lines.map(({ category, total }) => (
                          <div key={category.id}>
                            <FormInput
                              name={`costs.${category.id}`}
                              label={`${category.name} (${COST_CATEGORY_TYPE_LABEL[category.costType]})`}
                              currency
                              placeholder="e.g. 50.000"
                            />
                            <p className="mt-2 text-xs text-ink-muted tabular-nums">
                              {category.costType === "PER_ITEM"
                                ? `Harga satuan × ${volume.toLocaleString("id-ID")} = ${formatRupiah(total)}`
                                : `Nilai borongan: ${formatRupiah(total)}`}
                            </p>
                          </div>
                        ))}
                      </div>
                      <div className="flex items-center justify-between gap-4 rounded-xl border border-success-border bg-success-bg/50 px-5 py-4">
                        <p className="text-sm text-ink-secondary">
                          Total cost pekerjaan
                        </p>
                        <p className="text-lg font-semibold text-primary tabular-nums">
                          {formatRupiah(previewTotal)}
                        </p>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
            <div className="mx-6 grid grid-cols-2 gap-4 border-t border-neutral-border py-5">
              <Button
                type="button"
                variant="outline"
                className="h-11 border-primary text-primary hover:bg-primary-surface hover:text-primary"
                onClick={onClose}
                disabled={save.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" className="h-11" disabled={save.isPending}>
                {save.isPending ? "Menyimpan..." : row ? "Save Change" : "Save"}
              </Button>
            </div>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
