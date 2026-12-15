"use client";

import { AlertTriangle } from "lucide-react";
import { useMemo } from "react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import FormSelect from "@/components/ui/form-select";
import { MAX_WBS_DEPTH, type CostWbsRow, useCostWbsMutations } from "@/hooks/use-cost-wbs";
import { formatRupiah } from "@/lib/helper";

const ROOT = "__root__";

/** Pindahkan pekerjaan (beserta sub-pekerjaannya) ke induk lain. Hanya induk yang valid yang ditawarkan. */
export function WbsMoveDialog({ projectId, row, rows, onClose }: { projectId: string; row: CostWbsRow; rows: CostWbsRow[]; onClose: () => void }) {
  const { reparent } = useCostWbsMutations(projectId);
  const form = useForm<{ parentId: string }>({ defaultValues: { parentId: "" } });
  const selected = useWatch({ control: form.control, name: "parentId" });

  const options = useMemo(() => {
    // rows berurutan pre-order: cabang = baris ini + baris berikutnya yang levelnya lebih dalam.
    const start = rows.findIndex((item) => item.id === row.id);
    const branch = new Set<string>([row.id]);
    let deepest = row.level;
    for (let next = start + 1; next < rows.length && rows[next]!.level > row.level; next++) {
      branch.add(rows[next]!.id);
      deepest = Math.max(deepest, rows[next]!.level);
    }
    const height = deepest - row.level + 1;
    const targets = rows
      .filter((item) => !branch.has(item.id) && item.id !== row.parentId && item.level + height <= MAX_WBS_DEPTH)
      .map((item) => ({ value: item.id, label: `${item.code}  ${item.description}` }));
    return row.parentId ? [{ value: ROOT, label: "Level teratas (jadi parent utama)" }, ...targets] : targets;
  }, [row, rows]);

  const target = rows.find((item) => item.id === selected);
  const targetLosesCosts = Boolean(target?.isLeaf && (Number(target.total) > 0 || Number(target.volume) > 0));

  const submit = form.handleSubmit(async ({ parentId }) => {
    if (!parentId) {
      form.setError("parentId", { message: "Pilih induk tujuan." });
      return;
    }
    try {
      await reparent.mutateAsync({ id: row.id, parentId: parentId === ROOT ? null : parentId });
      onClose();
    } catch {
      // Pesan error ditampilkan oleh mutation.
    }
  });

  return (
    <Dialog open onOpenChange={(open) => !open && !reparent.isPending && onClose()}>
      <DialogContent className="flex flex-col gap-0 overflow-visible p-0 sm:max-w-xl">
        <div className="border-b border-neutral-border px-6 py-5">
          <DialogTitle className="text-xl font-semibold text-ink">Pindahkan Pekerjaan</DialogTitle>
          <DialogDescription className="sr-only">Pilih induk tujuan untuk pekerjaan ini beserta sub-pekerjaannya.</DialogDescription>
        </div>
        <FormProvider {...form}>
          <form onSubmit={submit} className="flex flex-col">
            <div className="space-y-5 px-6 py-5">
              <div className="rounded-xl border border-primary-border bg-primary-surface/60 px-5 py-4 text-sm text-ink-secondary">
                <span className="font-semibold text-ink">
                  {row.code} {row.description}
                </span>{" "}
                beserta sub-pekerjaannya akan dipindah ke induk yang dipilih dan diletakkan paling bawah.
              </div>
              {options.length === 0 ? (
                <p className="rounded-xl border border-dashed border-neutral-border px-5 py-4 text-center text-sm text-ink-muted">
                  Tidak ada induk tujuan yang valid (maksimal {MAX_WBS_DEPTH} tingkat).
                </p>
              ) : (
                <FormSelect name="parentId" label="Induk Tujuan" placeholder="Pilih induk tujuan" options={options} required searchable filterOptionsBySearch portalInsideDialog />
              )}
              {targetLosesCosts && (
                <div className="flex gap-2 rounded-xl border border-warning-border bg-warning-bg px-5 py-4 text-sm text-warning">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <span>
                    &quot;{target?.description}&quot; akan menjadi pekerjaan induk. Volume dan harga di sana ({formatRupiah(Number(target?.total ?? 0))}) akan dihapus.
                  </span>
                </div>
              )}
            </div>
            <div className="mx-6 grid grid-cols-2 gap-4 border-t border-neutral-border py-5">
              <Button type="button" variant="outline" className="h-11 border-primary text-primary hover:bg-primary-surface hover:text-primary" onClick={onClose} disabled={reparent.isPending}>
                Cancel
              </Button>
              <Button type="submit" className="h-11" disabled={reparent.isPending || options.length === 0}>
                {reparent.isPending ? "Memindahkan..." : "Pindahkan"}
              </Button>
            </div>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
