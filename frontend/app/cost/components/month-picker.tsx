"use client";

import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const key = (year: number, month: number) => `${year}-${String(month + 1).padStart(2, "0")}`;

/** Pilih bulan (YYYY-MM) lewat kalender bulan; null = semua periode. Bulan setelah bulan berjalan tidak bisa dipilih. */
export function MonthPicker({ value, onChange }: { value: string | null; onChange: (value: string | null) => void }) {
  const now = new Date();
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(() => (value ? Number(value.slice(0, 4)) : now.getFullYear()));
  const label = value ? `${MONTHS[Number(value.slice(5, 7)) - 1]} ${value.slice(0, 4)}` : "Semua periode";
  const pick = (next: string | null) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setViewYear(value ? Number(value.slice(0, 4)) : now.getFullYear());
      }}
    >
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" className="h-10 gap-2 font-medium" aria-label="Periode">
          <CalendarDays className="size-4 text-ink-muted" />
          {label}
          <ChevronDown className="size-4 text-ink-muted" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-3">
        <div className="flex items-center justify-between">
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Tahun sebelumnya" onClick={() => setViewYear((year) => year - 1)}>
            <ChevronLeft className="size-4" />
          </Button>
          <span className="font-semibold text-ink tabular-nums">{viewYear}</span>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Tahun berikutnya" disabled={viewYear >= now.getFullYear()} onClick={() => setViewYear((year) => year + 1)}>
            <ChevronRight className="size-4" />
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {MONTHS.map((name, index) => {
            const current = key(viewYear, index);
            const future = viewYear > now.getFullYear() || (viewYear === now.getFullYear() && index > now.getMonth());
            return (
              <button
                key={name}
                type="button"
                disabled={future}
                aria-pressed={value === current}
                onClick={() => pick(current)}
                className={cn(
                  "h-9 cursor-pointer rounded-md text-sm transition-colors disabled:cursor-not-allowed disabled:text-ink-subtle disabled:opacity-50",
                  value === current ? "bg-primary font-semibold text-white" : "text-ink hover:bg-primary-surface hover:text-primary",
                )}
              >
                {name}
              </button>
            );
          })}
        </div>
        <Button type="button" variant="outline" className={cn("h-9 w-full", !value && "border-primary text-primary")} onClick={() => pick(null)}>
          Semua periode
        </Button>
      </PopoverContent>
    </Popover>
  );
}
