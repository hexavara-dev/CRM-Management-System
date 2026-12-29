"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { RupiahInput } from "@/components/ui/rupiah-input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { HighlightText } from "@/components/ui/highlight-text";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { COST_CATEGORY_TYPE_LABEL } from "@/hooks/use-cost-master";
import type { CostWbsCategory, CostWbsRow } from "@/hooks/use-cost-wbs";
import { cn } from "@/lib/utils";

const CELL = "cursor-text rounded px-1.5 py-1 -mx-1.5 hover:bg-primary-surface/70 hover:outline hover:outline-1 hover:outline-primary/30";
// Sel angka (volume/harga) mengisi lebar kolom dengan garis putus-putus agar jelas bisa diisi.
const FIELD = "flex min-h-8 w-full min-w-24 items-center rounded border border-dashed border-neutral-border px-2 py-1 text-left hover:border-primary/50 hover:bg-primary-surface/70";

/** Satuan volume yang umum di pekerjaan konstruksi; dipilih agar penulisan seragam. */
export const WBS_UNITS = ["m", "m²", "m³", "kg", "ton", "liter", "unit", "buah", "titik", "set", "batang", "lembar", "sak", "roll", "ls", "OH", "hari", "bulan"] as const;

/** Rupiah dengan sampai 2 angka desimal (harga satuan boleh berkoma). */
export const formatPrice = (value: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(value);

export const formatVolume = (row: Pick<CostWbsRow, "volume" | "unit">) =>
  Number(row.volume) ? `${Number(row.volume).toLocaleString("id-ID", { maximumFractionDigits: 3 })} ${row.unit ?? ""}`.trim() : "-";

/** Teks yang bisa diklik lalu diedit; Enter/keluar = simpan, Esc = batal. */
export function EditableText({
  value,
  onSave,
  onCancel,
  editable,
  autoEdit,
  truncate,
  highlight,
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
  /** Satu baris dengan "..."; teks lengkap muncul di tooltip bila terpotong. */
  truncate?: boolean;
  /** Kata pencarian yang ditandai kuning saat tidak diedit. */
  highlight?: string;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
}) {
  const [editing, setEditing] = useState(!!autoEdit);
  const [text, setText] = useState(value);
  const [tip, setTip] = useState(false);
  const label = useRef<HTMLSpanElement>(null);
  const done = useRef(false);

  const start = () => {
    if (!editable) return;
    setText(value);
    done.current = false;
    setEditing(true);
  };
  const finish = async (save: boolean, fromBlur = false) => {
    if (done.current) return;
    const next = text.trim();
    // Draf yang masih kosong tidak dibuang hanya karena fokus berpindah; batal lewat Esc.
    if (autoEdit && fromBlur && !next) return;
    done.current = true;
    if (save && next && next !== value) {
      try {
        await onSave(next);
      } catch {
        // Pesan error ditampilkan oleh mutation. Draf tetap terbuka agar bisa diperbaiki; sel biasa kembali seperti semula.
        if (autoEdit) {
          done.current = false;
          return;
        }
      }
    } else if (!next || !save) onCancel?.();
    setEditing(false);
  };

  if (!editing) {
    const content = (
      <span
        ref={label}
        role={editable ? "button" : undefined}
        tabIndex={editable ? 0 : undefined}
        onClick={start}
        onKeyDown={(event) => (event.key === "Enter" || event.key === "F2") && start()}
        className={cn(truncate ? "block min-w-0 truncate" : "break-words", editable && CELL, className)}
      >
        {value ? <HighlightText text={value} query={highlight} /> : <span className="text-ink-subtle">{placeholder}</span>}
      </span>
    );
    if (!truncate) return content;
    return (
      <Tooltip open={tip} onOpenChange={(open) => setTip(open && !!label.current && label.current.scrollWidth > label.current.clientWidth)}>
        <TooltipTrigger asChild>{content}</TooltipTrigger>
        <TooltipContent className="break-words">{value}</TooltipContent>
      </Tooltip>
    );
  }
  return (
    <Input
      autoFocus
      value={text}
      maxLength={500}
      placeholder={placeholder}
      onChange={(event) => {
        // Ketikan baru membuka kembali penyimpanan, agar draf tidak pernah terkunci oleh percobaan sebelumnya.
        done.current = false;
        setText(event.target.value);
      }}
      onBlur={() => finish(true, true)}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          finish(true);
        }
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
  className,
}: {
  row: CostWbsRow;
  editable: boolean;
  onSave: (input: { volume: number; unit: string | null }) => Promise<unknown>;
  className?: string;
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
    const nextVolume = volume === "" ? 0 : Math.round(Number(volume) * 1000) / 1000;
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
      <span role={editable ? "button" : undefined} tabIndex={editable ? 0 : undefined} onClick={start} onKeyDown={(event) => event.key === "Enter" && start()} className={cn("whitespace-nowrap", editable ? cn(FIELD, "cursor-text") : undefined, className)}>
        <TruncateTip text={formatVolume(row)} />
      </span>
    );
  }
  // Satuan lama di luar daftar tetap ditampilkan agar tidak hilang saat disimpan.
  const unitOptions = [...(unit && !(WBS_UNITS as readonly string[]).includes(unit) ? [unit] : []), ...WBS_UNITS].map((option) => ({ value: option, label: option }));
  const keys = (event: React.KeyboardEvent) => {
    if (event.key === "Enter") finish(true);
    if (event.key === "Escape") finish(false);
  };
  return (
    <div
      ref={box}
      // Lebih lebar dari kolomnya: tampil di atas kolom sebelahnya selama diedit.
      className="relative z-10 flex w-56 gap-1 bg-white"
      // Simpan saat fokus keluar dari input dan dropdown satuan (dropdown dirender di portal).
      onBlur={(event) => {
        const next = event.relatedTarget as HTMLElement | null;
        if (box.current?.contains(next) || next?.closest("[data-radix-popper-content-wrapper]")) return;
        finish(true);
      }}
    >
      <Input autoFocus type="number" inputMode="decimal" step="0.001" min="0" value={volume} onChange={(event) => {
          const next = clampDecimals(event.target.value, 3);
          if (Number(next) <= MAX_VOLUME) setVolume(next);
        }} onKeyDown={keys} aria-label="Volume" className="h-8 text-right" />
      <SearchableSelect
        value={unit || undefined}
        onChange={(next) => setUnit(next ?? "")}
        placeholder="Satuan"
        searchPlaceholder="Cari satuan..."
        clearable={false}
        options={unitOptions}
        className="w-28 shrink-0"
        triggerClassName="h-8"
      />
    </div>
  );
}

/** Teks satu baris terpotong "..."; tooltip hanya muncul bila teksnya memang terpotong. */
export function TruncateTip({ text, className, highlight }: { text: string; className?: string; highlight?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <Tooltip open={open} onOpenChange={(next) => setOpen(next && !!ref.current && ref.current.scrollWidth > ref.current.clientWidth)}>
      <TooltipTrigger asChild>
        <span ref={ref} className={cn("block min-w-0 truncate", className)}>
          <HighlightText text={text} query={highlight} />
        </span>
      </TooltipTrigger>
      <TooltipContent className="break-words">{text}</TooltipContent>
    </Tooltip>
  );
}

/** Batas nilai sesuai validasi backend; ketikan yang melebihinya diabaikan. */
const MAX_VOLUME = 999_999_999_999;
const MAX_PRICE = 999_999_999_999_999;

/** Potong angka di belakang koma agar sesuai batas desimal di database. */
function clampDecimals(text: string, places: number) {
  const [int, frac] = text.split(".");
  return frac === undefined ? text : `${int}.${frac.slice(0, places)}`;
}

/** Harga satuan = jumlah harga per kategori CBS; diubah lewat popover per kategori. */
export function PriceCell({
  row,
  categories,
  editable,
  onSave,
  className,
}: {
  row: CostWbsRow;
  categories: CostWbsCategory[];
  editable: boolean;
  onSave: (costs: { categoryId: string; unitCost: number }[]) => Promise<unknown>;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const sum = row.costs.reduce((total, cost) => total + Number(cost.unitCost), 0);
  // Kategori aktif proyek, ditambah kategori nonaktif yang masih dipakai pekerjaan ini.
  const shown = categories.filter((category) => category.isActive || row.costs.some((cost) => cost.categoryId === category.id));
  const volume = Number(row.volume) || 0;

  useEffect(() => {
    if (open) setValues(Object.fromEntries(row.costs.map((cost) => [cost.categoryId, String(Number(cost.unitCost))])));
  }, [open, row.costs]);

  const label: ReactNode = row.costs.length ? formatPrice(sum) : <span className="text-ink-subtle">-</span>;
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
          .map(([categoryId, value]) => ({ categoryId, unitCost: Math.round(Number(value) * 100) / 100 })),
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
        <button type="button" className={cn("whitespace-nowrap tabular-nums", FIELD, "cursor-pointer", row.costs.length && "underline underline-offset-4", className)}>
          {row.costs.length ? <TruncateTip text={formatPrice(sum)} /> : label}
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
                  decimals={2}
                  value={values[category.id] ?? ""}
                  onValueChange={(digits) => Number(digits) <= MAX_PRICE && setValues((current) => ({ ...current, [category.id]: digits }))}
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
          <span className="font-semibold text-primary tabular-nums">{formatPrice(total)}</span>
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
