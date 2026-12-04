"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import { FIELD_LABEL, INPUT } from "@/app/projects/create/form-styles";
import { PhotoPicker } from "@/components/projects/photo-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RupiahInput } from "@/components/ui/rupiah-input";
import { LEGACY_SPECIFICATIONS, newVariant, specSummary, type PriceAdditionDraft, type UnitSpecification, type VariantDraft } from "@/lib/unit-specs";
import { cn } from "@/lib/utils";

/** Batas stok per varian, sama dengan validasi backend. */
const MAX_STOCK = 1000;
const clampStock = (value: string) => (value !== "" && Number(value) > MAX_STOCK ? String(MAX_STOCK) : value);

/** Ukuran modal tipe: lebar, tinggi tetap, isi di-scroll per panel. */
export const TYPE_DIALOG_CLASS =
  "flex h-[min(92dvh,760px)] w-[calc(100%-2rem)] max-w-none flex-col overflow-hidden sm:max-w-7xl";
export const TYPE_FORM_CLASS = "flex min-h-0 flex-1 flex-col gap-4";

const isComplete = (variant: VariantDraft) =>
  !!variant.name.trim() && variant.stock !== "" && variant.basePrice !== "";

const idr = (value: number) => `Rp ${Math.round(value).toLocaleString("id-ID")}`;
const priceAdditionTotal = (basePrice: string, additions: PriceAdditionDraft[]) =>
  additions.reduce((total, addition) => {
    const value = Number(addition.value) || 0;
    return total + (addition.type === "PERCENTAGE" ? (Number(basePrice) || 0) * value / 100 : value);
  }, 0);

function PriceAdditionsEditor({ variant, onChange }: { variant: VariantDraft; onChange: (priceAdditions: PriceAdditionDraft[]) => void }) {
  const enabled = variant.priceAdditions.length > 0;
  const additionsTotal = priceAdditionTotal(variant.basePrice, variant.priceAdditions);
  const referencePrice = (Number(variant.basePrice) || 0) + additionsTotal;
  const add = () => onChange([...variant.priceAdditions, { key: crypto.randomUUID(), name: "", type: "NOMINAL", value: "", description: "" }]);
  const update = (key: string, patch: Partial<PriceAdditionDraft>) => onChange(variant.priceAdditions.map((item) => item.key === key ? { ...item, ...patch } : item));
  const remove = (key: string) => onChange(variant.priceAdditions.filter((item) => item.key !== key));
  return (
    <section className="overflow-hidden rounded-lg border border-[#D9E8F3] bg-[#F8FBFE]">
      <div className="flex items-center justify-between gap-3 px-3 py-2.5">
        <label className="flex cursor-pointer items-start gap-2">
          <input type="checkbox" checked={enabled} onChange={(event) => onChange(event.target.checked ? [{ key: crypto.randomUUID(), name: "", type: "NOMINAL", value: "", description: "" }] : [])} className="mt-0.5 size-4 accent-[#1980C0]" />
          <span><span className="block text-xs font-semibold text-[#1f1f1f]">Komponen Biaya Tambahan</span><span className="block text-[10px] text-[#667085]">Tambahkan komponen biaya lain sebagai acuan awal harga jual (opsional).</span></span>
        </label>
        {enabled && <Button type="button" variant="outline" onClick={add} className="h-7 gap-1 border-[#1980C0] bg-white px-2 text-[11px] text-[#1980C0]"><Plus className="size-3" />Tambah Komponen</Button>}
      </div>
      {enabled && <div className="border-t border-[#D9E8F3] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[650px] text-[11px]">
            <thead className="bg-[#F4F8FC] text-left text-[#475467]"><tr><th className="px-3 py-2">Komponen Biaya</th><th className="px-3 py-2">Tipe</th><th className="px-3 py-2">Nilai</th><th className="px-3 py-2">Keterangan</th><th className="w-10 px-2 py-2" /></tr></thead>
            <tbody>{variant.priceAdditions.map((addition) => <tr key={addition.key} className="border-t border-[#EEF2F6]"><td className="px-3 py-1.5"><Input required maxLength={150} value={addition.name} placeholder="Contoh: Biaya BPHTB" className="h-8 text-xs" onChange={(event) => update(addition.key, { name: event.target.value })} /></td><td className="px-3 py-1.5"><select value={addition.type} onChange={(event) => update(addition.key, { type: event.target.value as PriceAdditionDraft["type"] })} className="h-8 rounded-md border border-input bg-background px-2 text-xs"><option value="NOMINAL">Nominal</option><option value="PERCENTAGE">Persentase</option></select></td><td className="px-3 py-1.5">{addition.type === "NOMINAL" ? <RupiahInput required value={addition.value} onValueChange={(value) => update(addition.key, { value })} className="h-8 text-xs" /> : <Input required type="number" min="0" max="100" step="0.01" value={addition.value} placeholder="0" className="h-8 text-xs" onChange={(event) => update(addition.key, { value: event.target.value })} />}</td><td className="px-3 py-1.5"><Input maxLength={255} value={addition.description} placeholder={addition.type === "PERCENTAGE" ? "Contoh: 5% dari harga dasar" : "Opsional"} className="h-8 text-xs" onChange={(event) => update(addition.key, { description: event.target.value })} /></td><td className="px-2 py-1.5"><Button type="button" variant="ghost" size="icon" onClick={() => remove(addition.key)} aria-label={`Hapus ${addition.name || "komponen biaya"}`} className="size-7 text-[#D64545]"><Trash2 className="size-3.5" /></Button></td></tr>)}</tbody>
          </table>
        </div>
        <div className="space-y-1 border-t border-[#D9E8F3] bg-[#E8F3FA] px-3 py-2">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-[#1f1f1f]">Total Komponen Biaya Tambahan</span>
            <span className="text-sm font-semibold text-[#1980C0]">{idr(additionsTotal)}</span>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-[#C9DFEE] pt-1.5">
            <span className="text-xs font-semibold text-[#1f1f1f]">Harga Acuan Jual</span>
            <span className="text-sm font-bold text-[#075BEA]">{idr(referencePrice)}</span>
          </div>
        </div>
      </div>}
    </section>
  );
}

/** Dua panel: info tipe dan daftar varian di kiri, form varian terpilih di kanan. */
export function VariantEditor({
  variants,
  onChange,
  createdUnits,
  specifications,
  children,
}: {
  variants: VariantDraft[];
  onChange: (update: (variants: VariantDraft[]) => VariantDraft[]) => void;
  /** Jumlah unit yang sudah dibuat; varian yang punya unit tidak dapat dihapus. */
  createdUnits: (variant: VariantDraft) => number;
  specifications?: UnitSpecification[];
  /** Info tipe (nama, gambar) di atas daftar varian. */
  children: ReactNode;
}) {
  const fields = specifications ?? LEGACY_SPECIFICATIONS;
  const [selectedKey, setSelectedKey] = useState(variants[0]?.key);
  const active = variants.find((item) => item.key === selectedKey) ?? variants[0];

  // Gulir daftarnya saja (bukan modal) agar varian terpilih terlihat.
  const listRef = useRef<HTMLUListElement>(null);
  const activeKey = active?.key;
  useEffect(() => {
    const list = listRef.current;
    const item = list?.querySelector<HTMLElement>("[aria-current='true']");
    if (!activeKey || !list || !item) return;
    const listBox = list.getBoundingClientRect();
    const itemBox = item.getBoundingClientRect();
    if (itemBox.top < listBox.top) list.scrollTop -= listBox.top - itemBox.top + 8;
    else if (itemBox.bottom > listBox.bottom) list.scrollTop += itemBox.bottom - listBox.bottom + 8;
  }, [activeKey]);

  const update = (key: string, patch: Partial<VariantDraft>) =>
    onChange((current) => current.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  const add = () => {
    const variant = newVariant("", active, fields);
    onChange((current) => [...current, variant]);
    setSelectedKey(variant.key);
  };
  const remove = (key: string) => {
    const index = variants.findIndex((item) => item.key === key);
    if (key === active?.key) setSelectedKey((variants[index + 1] ?? variants[index - 1])?.key);
    onChange((current) => current.filter((item) => item.key !== key));
  };

  // Browser tidak dapat menampilkan pesan untuk form varian yang tersembunyi, jadi variannya dipilih dulu.
  const revealInvalid = (event: FormEvent<HTMLDivElement>, key: string) => {
    if (key === active?.key) return;
    event.preventDefault();
    const input = event.target as HTMLInputElement;
    if (input !== input.form?.querySelector("input:invalid")) return;
    setSelectedKey(key);
    setTimeout(() => input.reportValidity(), 50);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto md:grid md:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)] md:overflow-hidden">
      <div className="flex shrink-0 flex-col gap-4 md:min-h-0">
        {children}
        <div className="flex min-h-0 flex-1 flex-col rounded-lg border border-[#E4E4E7]">
          <div className="flex items-center justify-between gap-2 border-b border-[#E4E4E7] px-3 py-2">
            <p className="text-sm font-semibold text-[#1f1f1f]">Varian ({variants.length})</p>
            <Button type="button" variant="outline" className="h-8 text-xs" onClick={add} title="Spesifikasi disalin dari varian terpilih">
              <Plus className="mr-1 size-3.5" />
              Tambah
            </Button>
          </div>
          <ul ref={listRef} className="max-h-48 min-h-28 flex-1 space-y-1 overflow-y-auto p-2 md:max-h-none">
            {variants.map((variant, index) => {
              const selected = variant.key === active?.key;
              const created = createdUnits(variant);
              const label = variant.name.trim() || `Varian ${index + 1}`;
              return (
                <li
                  key={variant.key}
                  className={cn(
                    "flex items-center rounded-lg border border-transparent",
                    selected ? "border-[#1980C0] bg-[#E8F3FA]" : "hover:bg-[#F4F4F5]",
                  )}
                >
                  <button
                    type="button"
                    aria-current={selected}
                    onClick={() => setSelectedKey(variant.key)}
                    className="min-w-0 flex-1 cursor-pointer px-3 py-2 text-left"
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className={cn("text-sm font-semibold", selected ? "text-[#1980C0]" : "text-[#1f1f1f]")}>{label}</span>
                      <span className="shrink-0 text-xs text-[#667085]">{variant.stock || 0} unit</span>
                    </span>
                    <span className={cn("block text-[11px] leading-4", isComplete(variant) ? "text-[#667085]" : "text-[#B54708]")}>
                      {isComplete(variant) ? specSummary(variant.specs, fields) : "Belum lengkap"}
                    </span>
                  </button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Hapus varian ${label}`}
                    title={created > 0 ? `${created} unit sudah dibuat dari varian ini` : "Hapus varian"}
                    disabled={variants.length === 1 || created > 0}
                    onClick={() => remove(variant.key)}
                    className="mr-1 size-8 shrink-0 text-[#D64545] hover:bg-[#FDECEC] hover:text-[#B42318]"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <div className="shrink-0 rounded-lg border border-[#E4E4E7] p-4 md:min-h-0 md:overflow-y-auto">
        {variants.map((variant, index) => {
          const created = createdUnits(variant);
          return (
            <div
              key={variant.key}
              onInvalidCapture={(event) => revealInvalid(event, variant.key)}
              className={cn("space-y-5", variant.key !== active?.key && "hidden")}
            >
              <div>
                <p className="text-base font-semibold text-[#1f1f1f]">{variant.name.trim() || `Varian ${index + 1}`}</p>
                <p className="text-xs text-[#667085]">
                  {created > 0 ? `${created} unit sudah dibuat dari varian ini.` : "Stok, harga, dan spesifikasi unit untuk varian ini."}
                </p>
              </div>
              <div className="grid gap-x-4 gap-y-4 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,0.6fr)_minmax(0,1.2fr)]">
                <label>
                  <span className={FIELD_LABEL}>Nama varian</span>
                  <Input
                    required
                    maxLength={150}
                    value={variant.name}
                    placeholder="Contoh: Standard"
                    className={INPUT}
                    onChange={(event) => update(variant.key, { name: event.target.value })}
                  />
                </label>
                <label>
                  <span className={FIELD_LABEL}>Stock</span>
                  <Input
                    type="number"
                    required
                    min={created}
                    max={MAX_STOCK}
                    value={variant.stock}
                    placeholder="0"
                    className={INPUT}
                    onChange={(event) => update(variant.key, { stock: clampStock(event.target.value) })}
                  />
                </label>
                <label>
                  <span className={FIELD_LABEL}>Harga dasar</span>
                  <RupiahInput
                    required
                    value={variant.basePrice}
                    placeholder="0"
                    // Tanpa padding pembungkus agar harga miliaran tidak terpotong.
                    className={cn(INPUT, "px-0")}
                    onValueChange={(basePrice) => update(variant.key, { basePrice })}
                  />
                </label>
              </div>
              <PriceAdditionsEditor variant={variant} onChange={(priceAdditions) => update(variant.key, { priceAdditions })} />
              <div>
                <p className="mb-3 border-t border-[#EDEDED] pt-4 text-sm font-semibold text-[#1f1f1f]">Spesifikasi unit</p>
                <div className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3">
                  {fields.map((field) => (
                    <label key={field.code}>
                      <span className={FIELD_LABEL}>
                        {field.name}
                        {field.unit ? ` (${field.unit})` : ""}
                      </span>
                      {field.dataType === "STRING" ? (
                        <label className="flex h-9 items-center gap-2 rounded-md border border-input px-3 text-sm font-normal">
                          <input
                            type="checkbox"
                            checked={variant.specs[field.code] === "1"}
                            onChange={(event) => update(variant.key, { specs: { ...variant.specs, [field.code]: event.target.checked ? "1" : "" } })}
                          />
                          Tersedia
                        </label>
                      ) : (
                        <Input
                          type="number"
                          min={0}
                          step={field.unit ? 0.01 : 1}
                          value={variant.specs[field.code] ?? ""}
                          placeholder="0"
                          className={INPUT}
                          onFocus={(event) => event.currentTarget.select()}
                          onChange={(event) => update(variant.key, { specs: { ...variant.specs, [field.code]: event.target.value } })}
                        />
                      )}
                    </label>
                  ))}
                </div>
              </div>
              <div className="border-t border-[#EDEDED] pt-4">
                <PhotoPicker
                  label="Foto varian"
                  photos={variant.photos}
                  onChange={(change) =>
                    onChange((current) =>
                      current.map((item) => (item.key === variant.key ? { ...item, photos: change(item.photos) } : item)),
                    )
                  }
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Pesan bila nama varian kembar; null bila aman. */
export function duplicateVariantName(variants: VariantDraft[]): string | null {
  const names = variants.map((item) => item.name.trim().toLocaleLowerCase("id-ID"));
  return new Set(names).size === names.length ? null : "Nama varian dalam satu tipe tidak boleh sama.";
}
