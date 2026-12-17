"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { RupiahInput } from "@/components/ui/rupiah-input";
import { COST_CATEGORY_TYPE_LABEL } from "@/hooks/use-cost-master";
import type { CostWbsCategory, CostWbsRow } from "@/hooks/use-cost-wbs";
import { formatRupiah } from "@/lib/helper";
import { cn } from "@/lib/utils";

const CELL = "cursor-text rounded px-1.5 py-1 -mx-1.5 hover:bg-primary-surface/70 hover:outline hover:outline-1 hover:outline-primary/30";

export const formatVolume = (row: Pick<CostWbsRow, "volume" | "unit">) =>
  Number(row.volume) ? `${Number(row.volume).toLocaleString("id-ID", { maximumFractionDigits: 3 })} ${row.unit ?? ""}`.trim() : "-";

/** Teks yang bisa diklik lalu diedit; Enter/keluar = simpan, Esc = batal. */
export function EditableText({
  value,
  onSave,
  onCancel,
  editable,
  autoEdit,
  placeholder,
  className,
  inputClassName,
}: {
  value: string;
  onSave: (next: string) => Promise<unknown> | void;
  /** Dipanggil saat batal/kosong (mis. baris draf dibuang). */
  onCancel?: () => void;
  editable: boolean;
  autoEdit?: boolean;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
}) {
  const [editing, setEditing] = useState(!!autoEdit);
  const [text, setText] = useState(value);
  const done = useRef(false);

  const start = () => {
    if (!editable) return;
    setText(value);
    done.current = false;
    setEditing(true);
  };
  const finish = async (save: boolean) => {
    if (done.current) return;
    done.current = true;
    const next = text.trim();
    if (save && next && next !== value) {
      try {
        await onSave(next);
      } catch {
        // Pesan error ditampilkan oleh mutation; nilai kembali seperti semula.
      }
    } else if (!next || !save) onCancel?.();
    setEditing(false);
  };

  if (!editing) {
    return (
      <span
        role={editable ? "button" : undefined}
        tabIndex={editable ? 0 : undefined}
        onClick={start}
        onKeyDown={(event) => (event.key === "Enter" || event.key === "F2") && start()}
        className={cn("break-words", editable && CELL, className)}
      >
        {value || <span className="text-ink-subtle">{placeholder}</span>}
      </span>
    );
  }
  return (
    <Input
      autoFocus
      value={text}
      maxLength={500}
      placeholder={placeholder}
      onChange={(event) => setText(event.target.value)}
      onBlur={() => finish(true)}
      onKeyDown={(event) => {
        if (event.key === "Enter") finish(true);
        if (event.key === "Escape") finish(false);
      }}
      className={cn("h-8", inputClassName)}
    />
  );
}

/** Volume + satuan pekerjaan leaf, diedit langsung di sel. */
export function VolumeCell({
  row,
  editable,
  onSave,
}: {
  row: CostWbsRow;
  editable: boolean;
  onSave: (input: { volume: number; unit: string | null }) => Promise<unknown>;
}) {
  const [editing, setEditing] = useState(false);
  const [volume, setVolume] = useState("");
  const [unit, setUnit] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const done = useRef(false);

  const start = () => {
    if (!editable) return;
    setVolume(Number(row.volume) ? String(Number(row.volume)) : "");
    setUnit(row.unit ?? "");
    done.current = false;
    setEditing(true);
  };
  const finish = async (save: boolean) => {
    if (done.current) return;
    done.current = true;
    const nextVolume = volume === "" ? 0 : Number(volume);
    const nextUnit = unit.trim() || null;
    if (save && Number.isFinite(nextVolume) && nextVolume >= 0 && (nextVolume !== Number(row.volume) || nextUnit !== (row.unit ?? null))) {
      try {
        await onSave({ volume: nextVolume, unit: nextUnit });
      } catch {
        // Pesan error ditampilkan oleh mutation.
      }
    }
    setEditing(false);
  };

  if (!editing) {
    return (
      <span role={editable ? "button" : undefined} tabIndex={editable ? 0 : undefined} onClick={start} onKeyDown={(event) => event.key === "Enter" && start()} className={cn("whitespace-nowrap", editable && CELL)}>
        {formatVolume(row)}
      </span>
    );
  }
  const keys = (event: React.KeyboardEvent) => {
    if (event.key === "Enter") finish(true);
    if (event.key === "Escape") finish(false);
  };
  return (
    <div
      ref={box}
      className="flex w-44 gap-1"
      // Simpan saat fokus keluar dari kedua input.
      onBlur={(event) => !box.current?.contains(event.relatedTarget as Node) && finish(true)}
    >
      <Input autoFocus type="number" inputMode="decimal" step="0.001" min="0" value={volume} onChange={(event) => setVolume(event.target.value)} onKeyDown={keys} aria-label="Volume" className="h-8 text-right" />
      <Input value={unit} maxLength={20} placeholder="satuan" onChange={(event) => setUnit(event.target.value)} onKeyDown={keys} aria-label="Satuan" className="h-8 w-20" />
    </div>
  );
}

/** Harga satuan = jumlah harga per kategori CBS; diubah lewat popover per kategori. */
export function PriceCell({
  row,
  categories,
  editable,
  onSave,
}: {
  row: CostWbsRow;
  categories: CostWbsCategory[];
  editable: boolean;
  onSave: (costs: { categoryId: string; unitCost: number }[]) => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const sum = row.costs.reduce((total, cost) => total + Number(cost.unitCost), 0);
  // Kategori aktif proyek, ditambah kategori nonaktif yang masih dipakai pekerjaan ini.
  const shown = categories.filter((category) => category.isActive || row.costs.some((cost) => cost.categoryId === category.id));
  const volume = Number(row.volume) || 0;

  useEffect(() => {
    if (open) setValues(Object.fromEntries(row.costs.map((cost) => [cost.categoryId, String(Math.round(Number(cost.unitCost)))])));
  }, [open, row.costs]);

  const label: ReactNode = row.costs.length ? formatRupiah(sum) : <span className="text-ink-subtle">-</span>;
  if (!editable) {
    return row.costs.length ? <span className="border-b border-ink-secondary">{label}</span> : label;
  }
  const total = shown.reduce((acc, category) => {
    const unitCost = Number(values[category.id] || 0);
    return acc + (category.costType === "BORONGAN" ? unitCost : unitCost * volume);
  }, 0);
  const save = async () => {
    setSaving(true);
    try {
      await onSave(
        Object.entries(values)
          .filter(([, value]) => Number(value) > 0)
          .map(([categoryId, value]) => ({ categoryId, unitCost: Number(value) })),
      );
      setOpen(false);
    } catch {
      // Pesan error ditampilkan oleh mutation; popover tetap terbuka.
    } finally {
      setSaving(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={(next) => !saving && setOpen(next)}>
      <PopoverTrigger asChild>
        <button type="button" className={cn("whitespace-nowrap tabular-nums", CELL, row.costs.length && "underline underline-offset-4")}>
          {label}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-3">
        <div>
          <p className="text-sm font-semibold text-ink">Harga per Kategori CBS</p>
          <p className="text-xs text-ink-muted">{row.code} {row.description}</p>
        </div>
        {shown.length === 0 ? (
          <p className="rounded-lg border border-dashed border-neutral-border p-3 text-center text-xs text-ink-muted">Proyek belum memiliki kategori CBS. Pilih kategori di detail proyek terlebih dahulu.</p>
        ) : (
          <div className="-mx-1 max-h-72 space-y-2 overflow-y-auto px-1 py-1">
            {shown.map((category) => (
              <label key={category.id} className="block">
                <span className="mb-1 block text-xs text-ink-secondary">
                  {category.name} ({COST_CATEGORY_TYPE_LABEL[category.costType]})
                </span>
                <RupiahInput
                  value={values[category.id] ?? ""}
                  onValueChange={(digits) => setValues((current) => ({ ...current, [category.id]: digits }))}
                  onKeyDown={(event) => event.key === "Enter" && save()}
                  leading={<span className="text-ink-muted">Rp</span>}
                  className="h-9"
                />
              </label>
            ))}
          </div>
        )}
        <div className="flex items-center justify-between rounded-lg bg-neutral-surface px-3 py-2 text-sm">
          <span className="text-ink-secondary">Total biaya</span>
          <span className="font-semibold text-primary tabular-nums">{formatRupiah(total)}</span>
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => setOpen(false)}>
            Batal
          </Button>
          <Button type="button" size="sm" disabled={saving || shown.length === 0} onClick={save}>
            {saving ? "Menyimpan..." : "Simpan"}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
