"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { pageItems } from "@/lib/pagination";
import { cn } from "@/lib/utils";

const DEFAULT_PAGE_SIZES = [10, 25, 50];

/** Bagian bawah tabel: jumlah data, baris per halaman, dan nomor halaman (sama dengan halaman konfigurasi). */
export function TablePagination({
  page,
  limit,
  total,
  totalPages,
  rowCount,
  onPageChange,
  onLimitChange,
  pageSizes = DEFAULT_PAGE_SIZES,
  noun = "data",
  disabled = false,
  className,
}: {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  /** Jumlah baris di halaman ini. */
  rowCount: number;
  onPageChange: (page: number) => void;
  /** Tanpa handler, pilihan baris per halaman disembunyikan. */
  onLimitChange?: (limit: number) => void;
  pageSizes?: number[];
  /** Nama data pada ringkasan, mis. "template". */
  noun?: string;
  /** Mis. saat data sedang dimuat. */
  disabled?: boolean;
  className?: string;
}) {
  const start = (page - 1) * limit;
  const pages = Math.max(1, totalPages);
  return (
    <div className={cn("flex flex-col gap-3 text-sm text-[#475467] sm:flex-row sm:items-center sm:justify-between", className)}>
      <p>
        Menampilkan {total === 0 ? 0 : start + 1} – {start + rowCount} dari {total} {noun}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        {onLimitChange && (
        <span className="flex items-center gap-2">
          Baris per halaman
          <Select value={String(limit)} onValueChange={(value) => onLimitChange(Number(value))}>
            <SelectTrigger className="h-8 w-20" aria-label="Baris per halaman">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {pageSizes.map((size) => (
                <SelectItem key={size} value={String(size)}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </span>
        )}
        <div className="flex items-center gap-1">
          <Button type="button" variant="outline" size="icon-sm" aria-label="Halaman sebelumnya" disabled={disabled || page <= 1} onClick={() => onPageChange(page - 1)}>
            <ChevronLeft className="size-3.5" />
          </Button>
          {pageItems(page, pages).map((item, index) =>
            item === "gap" ? (
              <span key={`gap-${index}`} className="px-1 text-xs text-muted-foreground" aria-hidden="true">
                …
              </span>
            ) : (
              <Button
                key={item}
                type="button"
                variant="outline"
                size="icon-sm"
                aria-current={item === page ? "page" : undefined}
                disabled={disabled}
                onClick={() => onPageChange(item)}
                className={cn(item === page && "border-[#1980C0] bg-[#1980C0] text-white hover:bg-[#166ea6] hover:text-white")}
              >
                {item}
              </Button>
            ),
          )}
          <Button type="button" variant="outline" size="icon-sm" aria-label="Halaman berikutnya" disabled={disabled || page >= pages} onClick={() => onPageChange(page + 1)}>
            <ChevronRight className="size-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
