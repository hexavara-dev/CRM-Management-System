"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { type CostTerminLeaf, type CostTerminRow, useCostTerminMutations } from "@/hooks/use-cost-termins";
import { formatRupiah } from "@/lib/helper";
import { cn } from "@/lib/utils";

const VOLUME = /^\d{1,12}(\.\d{1,3})?$/;
const formatVolume = (value: number) => value.toLocaleString("id-ID", { maximumFractionDigits: 3 });

/** Atur volume setiap pekerjaan yang dikerjakan pada satu termin. Batasnya = sisa volume + alokasi termin ini sendiri. */
export function AllocationDialog({
  projectId,
  termin,
  leaves,
  onClose,
}: {
  projectId: string;
  termin: CostTerminRow;
  leaves: CostTerminLeaf[];
  onClose: () => void;
}) {
  const { allocate } = useCostTerminMutations(projectId);
  const current = new Map(termin.allocations.map((allocation) => [allocation.wbsItemId, Number(allocation.volume)]));
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(leaves.map((leaf) => [leaf.id, current.has(leaf.id) ? String(current.get(leaf.id)) : ""])),
  );

  const rows = leaves.map((leaf) => {
    const available = Number(leaf.remaining) + (current.get(leaf.id) ?? 0);
    const text = values[leaf.id]?.trim() ?? "";
    const volume = Number(text) || 0;
    const error = text === "" ? null : !VOLUME.test(text) ? "Maksimal 3 angka di belakang koma." : volume > available + 1e-9 ? `Melebihi sisa ${formatVolume(available)}.` : null;
    const value = Number(leaf.volume) > 0 ? (volume / Number(leaf.volume)) * Number(leaf.total) : 0;
    return { leaf, available, text, volume, error, value };
  });
  const hasError = rows.some((row) => row.error);
  const plannedValue = rows.reduce((sum, row) => sum + (row.error ? 0 : row.value), 0);

  const save = async () => {
    if (hasError) return;
    try {
      await allocate.mutateAsync({
        id: termin.id,
        allocations: rows.filter((row) => row.volume > 0).map((row) => ({ wbsItemId: row.leaf.id, volume: row.volume })),
      });
      onClose();
    } catch {
      // Pesan error ditampilkan oleh mutation; dialog tetap terbuka untuk diperbaiki.
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !allocate.isPending && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Atur Alokasi {termin.label}</DialogTitle>
          <DialogDescription>Isi volume pekerjaan yang direncanakan selesai pada termin ini. Kosongkan bila tidak dikerjakan.</DialogDescription>
        </DialogHeader>
        {leaves.length === 0 ? (
          <p className="rounded-lg border border-dashed border-[#E4E4E7] p-6 text-center text-sm text-[#6b6b6b]">
            Belum ada pekerjaan dengan volume. Susun WBS & RAB terlebih dahulu.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[#E4E4E7]">
            <table className="w-full min-w-[620px] text-sm">
              <thead className="bg-[#F8FAFC] text-left text-xs text-[#475467]">
                <tr>
                  <th className="px-3 py-2 font-medium">Pekerjaan</th>
                  <th className="px-3 py-2 text-right font-medium">Volume</th>
                  <th className="px-3 py-2 text-right font-medium">Tersedia</th>
                  <th className="w-40 px-3 py-2 font-medium">Volume termin ini</th>
                  <th className="px-3 py-2 text-right font-medium">Nilai rencana</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ leaf, available, text, error, value }) => (
                  <tr key={leaf.id} className="border-t border-[#F2F4F7] align-top">
                    <td className="px-3 py-2">
                      <span className="text-[#475467] tabular-nums">{leaf.code}</span> <span className="text-[#1f1f1f]">{leaf.description}</span>
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
                      {formatVolume(Number(leaf.volume))} {leaf.unit}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">{formatVolume(available)}</td>
                    <td className="px-3 py-2">
                      <Input
                        type="number"
                        inputMode="decimal"
                        step="0.001"
                        min="0"
                        max={available}
                        value={text}
                        aria-label={`Volume ${leaf.code} ${leaf.description}`}
                        aria-invalid={Boolean(error)}
                        disabled={available <= 0 && text === ""}
                        onChange={(event) => setValues((state) => ({ ...state, [leaf.id]: event.target.value }))}
                        className={cn("h-8", error && "border-destructive")}
                        placeholder="0"
                      />
                      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">{error ? "-" : formatRupiah(value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <DialogFooter className="items-center sm:justify-between">
          <span className="text-sm text-[#6b6b6b]">
            Nilai rencana: <span className="font-semibold text-[#1f1f1f] tabular-nums">{formatRupiah(plannedValue)}</span>
          </span>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={allocate.isPending}>
              Batal
            </Button>
            <Button type="button" onClick={save} disabled={allocate.isPending || hasError || leaves.length === 0} className="bg-[#1980C0] text-white hover:bg-[#166ea6]">
              {allocate.isPending ? "Menyimpan..." : "Simpan"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
