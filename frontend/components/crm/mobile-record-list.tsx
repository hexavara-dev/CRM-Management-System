"use client";

import { ChevronRight, Filter, Plus, Search } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { LabelBadge } from "@/app/crm-configuration/leads-label/label-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Satu card pada daftar mobile (Lead atau Deal). */
export type MobileRecordItem = {
  id: string;
  href: string;
  name: string;
  /** Baris keterangan di bawah nama (mis. produk, sumber - campaign). Baris kosong dilewati. */
  lines: (string | null | undefined)[];
  labels?: { id: string; name: string; color: string; icon?: string | null }[];
  /** Badge tambahan selain label prospek (mis. fase deal). */
  badge?: ReactNode;
  /** Tanggal acuan waktu relatif di kanan atas. */
  time?: string | null;
};

type Option = { id: string; name: string };
type LabelOption = Option & { color: string; icon?: string | null };

/** Waktu relatif singkat gaya chat: "Baru saja", "3 jam", "2 hari", "1 bulan". */
export function relativeTime(value?: string | null) {
  if (!value) return "";
  const diff = Date.now() - new Date(value).getTime();
  if (Number.isNaN(diff) || diff < 0) return "";
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "Baru saja";
  if (minutes < 60) return `${minutes} menit`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} hari`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} bulan`;
  return `${Math.floor(months / 12)} tahun`;
}

const AVATAR_TONES = [
  "bg-blue-100 text-blue-600",
  "bg-fuchsia-100 text-fuchsia-600",
  "bg-violet-100 text-violet-600",
  "bg-emerald-100 text-emerald-600",
  "bg-amber-100 text-amber-700",
  "bg-sky-100 text-sky-600",
];
/** Warna avatar konsisten per nama. */
export const avatarTone = (name: string) => AVATAR_TONES[[...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % AVATAR_TONES.length];

/** Panel bawah "Filter Prospek": radio label prospek + Terapkan. */
function ProspectFilterSheet({
  open,
  onOpenChange,
  labels,
  value,
  onApply,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  labels: LabelOption[];
  value?: string;
  onApply: (value: string | undefined) => void;
}) {
  const [draft, setDraft] = useState<string | undefined>(value);
  const options: (LabelOption | { id: undefined; name: string })[] = [{ id: undefined, name: "Semua Prospek" }, ...labels];
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (next) setDraft(value);
        onOpenChange(next);
      }}
    >
      <SheetContent side="bottom" className="max-h-[85dvh] gap-0 rounded-t-2xl">
        <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-neutral-300" aria-hidden="true" />
        <SheetHeader className="pb-2">
          <SheetTitle className="text-lg font-bold">Filter Prospek</SheetTitle>
          <SheetDescription className="sr-only">Saring daftar berdasarkan label prospek.</SheetDescription>
        </SheetHeader>
        <div role="radiogroup" aria-label="Label prospek" className="overflow-y-auto px-4">
          {options.map((option) => {
            const checked = draft === option.id;
            return (
              <button
                key={option.id ?? "all"}
                type="button"
                role="radio"
                aria-checked={checked}
                onClick={() => setDraft(option.id)}
                className="flex w-full cursor-pointer items-center gap-3 border-b border-neutral-200 py-3 text-left text-base text-[#141B34]"
              >
                <span className={cn("flex size-5 shrink-0 items-center justify-center rounded-full border-2", checked ? "border-[#0B63F6]" : "border-neutral-300")}>
                  {checked && <span className="size-2.5 rounded-full bg-[#0B63F6]" />}
                </span>
                {option.name}
              </button>
            );
          })}
        </div>
        <SheetFooter className="pt-4">
          <Button
            type="button"
            className="h-12 w-full rounded-xl bg-[#0B63F6] text-base hover:bg-[#0755D6]"
            onClick={() => {
              onApply(draft);
              onOpenChange(false);
            }}
          >
            Terapkan
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

/**
 * Daftar Leads/Deals untuk layar mobile: header, cari nama, chip fase, card mirip daftar chat, filter prospek,
 * dan "Muat lebih banyak". Data & filter dikelola halaman induk (sama dengan tampilan desktop).
 */
export function MobileRecordList({
  title,
  addLabel,
  onAdd,
  search,
  onSearchChange,
  searchPlaceholder,
  stages,
  stageId,
  onStageChange,
  labels,
  labelId,
  onLabelChange,
  items,
  total,
  isLoading,
  isFetching,
  errorText,
  onRetry,
  onLoadMore,
  emptyText,
  onSelect,
}: {
  title: string;
  addLabel: string;
  onAdd?: () => void;
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;
  stages: Option[];
  stageId?: string;
  onStageChange: (value: string | undefined) => void;
  /** Kosongkan untuk menyembunyikan tombol filter prospek. */
  labels?: LabelOption[];
  labelId?: string;
  onLabelChange?: (value: string | undefined) => void;
  items: MobileRecordItem[];
  total: number;
  isLoading: boolean;
  isFetching?: boolean;
  errorText?: string;
  onRetry?: () => void;
  /** Tidak diisi bila semua data sudah tampil. */
  onLoadMore?: () => void;
  emptyText: string;
  /** Bila diisi, ketuk card membuka quick action (bukan navigasi ke detail). */
  onSelect?: (item: MobileRecordItem) => void;
}) {
  const [filterOpen, setFilterOpen] = useState(false);
  const filtered = Boolean(search.trim() || stageId || labelId);
  const chips: (Option | { id: undefined; name: string })[] = [{ id: undefined, name: "Semua" }, ...stages];

  return (
    <div className="flex min-h-svh flex-col bg-white md:hidden">
      <header className="sticky top-0 z-10 space-y-3 bg-white px-4 pt-3 pb-2">
        <div className="flex items-center gap-3">
          <SidebarTrigger className="-ml-1 size-9" />
          <h1 className="min-w-0 flex-1 truncate text-xl font-bold text-[#141B34]">{title}</h1>
          {onAdd && (
            <Button type="button" size="icon" className="size-11 rounded-xl bg-[#0B63F6] hover:bg-[#0755D6]" aria-label={addLabel} onClick={onAdd}>
              <Plus className="size-6" />
            </Button>
          )}
        </div>
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-[#344054]" />
            <Input value={search} onChange={(event) => onSearchChange(event.target.value)} placeholder={searchPlaceholder} aria-label={searchPlaceholder} className="h-11 rounded-xl pl-10 text-base" />
          </div>
          {labels && onLabelChange && (<Button type="button" variant="outline" size="icon" className="relative size-11 shrink-0 rounded-xl" aria-label="Filter prospek" onClick={() => setFilterOpen(true)}>
            <Filter className="size-5" />
            {labelId && <span className="absolute top-2 right-2 size-2 rounded-full bg-[#0B63F6]" aria-hidden="true" />}
          </Button>)}
        </div>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="Fase">
          {chips.map((chip) => {
            const active = stageId === chip.id;
            return (
              <button
                key={chip.id ?? "all"}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onStageChange(chip.id)}
                className={cn(
                  "shrink-0 cursor-pointer rounded-full border px-4 py-2 text-sm whitespace-nowrap transition-colors",
                  active ? "border-[#0B63F6] bg-[#0B63F6] font-medium text-white" : "border-neutral-200 bg-white text-[#141B34]",
                )}
              >
                {chip.name}
              </button>
            );
          })}
        </div>
      </header>

      <ul className="flex-1 px-4">
        {isLoading ? (
          Array.from({ length: 5 }, (_, index) => (
            <li key={index} className="flex gap-3 border-b border-neutral-100 py-4">
              <Skeleton className="size-14 shrink-0 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-4 w-48" />
              </div>
            </li>
          ))
        ) : errorText ? (
          <li className="py-12 text-center text-sm text-[#667085]">
            {errorText}
            {onRetry && (
              <button type="button" className="ml-1 cursor-pointer font-medium text-[#B42318] underline" onClick={onRetry}>
                Coba lagi
              </button>
            )}
          </li>
        ) : items.length === 0 ? (
          <li className="py-12 text-center text-sm text-[#667085]">{filtered ? "Tidak ada yang cocok dengan pencarian atau filter." : emptyText}</li>
        ) : (
          items.map((item) => (
            <li key={item.id} className="border-b border-neutral-100">
              <RecordLink item={item} onSelect={onSelect}>
                <span className={cn("flex size-14 shrink-0 items-center justify-center rounded-full text-xl font-medium", avatarTone(item.name))} aria-hidden="true">
                  {item.name.trim().charAt(0).toUpperCase() || "?"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-2">
                    <span className="truncate text-lg font-bold text-[#141B34]">{item.name}</span>
                    {item.time && <span className="shrink-0 pt-1 text-sm text-[#667085]">{relativeTime(item.time)}</span>}
                  </span>
                  {item.lines.filter(Boolean).map((line, index) => (
                    <span key={index} className="block truncate text-[15px] text-[#475467]">
                      {line}
                    </span>
                  ))}
                  {(item.badge || item.labels?.length) && (
                    <span className="mt-1.5 flex flex-wrap gap-1.5">
                      {item.badge}
                      {item.labels?.map((label) => (
                        <LabelBadge key={label.id} name={label.name} color={label.color} icon={label.icon ?? undefined} className="px-2 py-0.5 text-sm" />
                      ))}
                    </span>
                  )}
                </span>
                <ChevronRight className="mt-6 size-5 shrink-0 text-[#141B34]" aria-hidden="true" />
              </RecordLink>
            </li>
          ))
        )}
      </ul>

      {!isLoading && !errorText && items.length > 0 && (
        <div className="space-y-2 px-4 py-4 text-center">
          <p className="text-xs text-[#667085]">
            Menampilkan {items.length} dari {total}
          </p>
          {onLoadMore && (
            <Button type="button" variant="outline" className="h-11 w-full rounded-xl" disabled={isFetching} onClick={onLoadMore}>
              {isFetching ? "Memuat..." : "Muat lebih banyak"}
            </Button>
          )}
        </div>
      )}

      {labels && onLabelChange && <ProspectFilterSheet open={filterOpen} onOpenChange={setFilterOpen} labels={labels} value={labelId} onApply={onLabelChange} />}
    </div>
  );
}

const CARD_CLASS = "flex w-full items-start gap-3 py-4 text-left active:bg-neutral-50";

function RecordLink({ item, onSelect, children }: { item: MobileRecordItem; onSelect?: (item: MobileRecordItem) => void; children: ReactNode }) {
  if (onSelect) {
    return (
      <button type="button" className={CARD_CLASS} onClick={() => onSelect(item)}>
        {children}
      </button>
    );
  }
  return (
    <Link href={item.href} className={CARD_CLASS}>
      {children}
    </Link>
  );
}
