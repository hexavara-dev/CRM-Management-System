"use client";

import { Search } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { HighlightText } from "@/components/ui/highlight-text";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCostBudgetLabel } from "@/hooks/use-cost-projects";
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
  const budgetLabel = useCostBudgetLabel(projectId);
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
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const shown = query ? rows.filter(({ leaf }) => `${leaf.code} ${leaf.description}`.toLowerCase().includes(query)) : rows;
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
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
        <div className="space-y-3 border-b border-neutral-border px-6 py-5">
          <div>
            <DialogTitle className="text-xl font-semibold text-ink">Atur Alokasi {termin.label}</DialogTitle>
            <DialogDescription className="text-sm text-ink-muted">Isi volume pekerjaan yang direncanakan selesai pada termin ini. Kosongkan bila tidak dikerjakan.</DialogDescription>
          </div>
          {leaves.length > 0 && (
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
              <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari kode atau pekerjaan" aria-label="Cari pekerjaan" className="h-9 pl-9" />
            </div>
          )}
        </div>
        <div className="flex min-h-0 flex-1 flex-col px-6 py-4">
        {leaves.length === 0 ? (
          <p className="rounded-lg border border-dashed border-neutral-border p-6 text-center text-sm text-ink-muted">
            Belum ada pekerjaan dengan volume. Susun WBS & {budgetLabel} terlebih dahulu.
          </p>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-neutral-border [&>div]:min-h-0 [&>div]:flex-1">
            <Table className="w-full min-w-[620px] text-sm">
              <TableHeader className="sticky top-0 z-10 bg-neutral-surface text-left text-xs text-ink-secondary">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="h-auto px-3 py-2 font-medium">Pekerjaan</TableHead>
                  <TableHead className="h-auto px-3 py-2 text-right font-medium">Volume</TableHead>
                  <TableHead className="h-auto px-3 py-2 text-right font-medium">Tersedia</TableHead>
                  <TableHead className="h-auto w-40 px-3 py-2 font-medium">Volume termin ini</TableHead>
                  <TableHead className="h-auto px-3 py-2 text-right font-medium">Nilai rencana</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.length === 0 && (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={5} className="py-8 text-center text-ink-muted">
                      Pekerjaan tidak ditemukan.
                    </TableCell>
                  </TableRow>
                )}
                {shown.map(({ leaf, available, text, error, value }) => (
                  <TableRow key={leaf.id} className="border-neutral-focus align-top">
                    <TableCell className="px-3 py-2">
                      <span className="text-ink-secondary tabular-nums">
                        <HighlightText text={leaf.code} query={search} />
                      </span> <span className="text-ink">
                        <HighlightText text={leaf.description} query={search} />
                      </span>
                    </TableCell>
                    <TableCell className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
                      {formatVolume(Number(leaf.volume))} {leaf.unit}
                    </TableCell>
                    <TableCell className="px-3 py-2 text-right whitespace-nowrap tabular-nums">{formatVolume(available)}</TableCell>
                    <TableCell className="px-3 py-2">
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
                    </TableCell>
                    <TableCell className="px-3 py-2 text-right whitespace-nowrap tabular-nums">{error ? "-" : formatRupiah(value)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        </div>
        <div className="mx-6 flex flex-col gap-3 border-t border-neutral-border py-5 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-sm text-ink-muted">
            Nilai rencana: <span className="font-semibold text-ink tabular-nums">{formatRupiah(plannedValue)}</span>
            {hasError && <span className="ml-2 text-destructive">· Ada volume yang belum valid</span>}
          </span>
          <div className="grid grid-cols-2 gap-3 sm:w-80">
            <Button type="button" variant="outline" className="h-11 border-primary text-primary hover:bg-primary-surface hover:text-primary" onClick={onClose} disabled={allocate.isPending}>
              Cancel
            </Button>
            <Button type="button" className="h-11" onClick={save} disabled={allocate.isPending || hasError || leaves.length === 0}>
              {allocate.isPending ? "Menyimpan..." : "Save"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
