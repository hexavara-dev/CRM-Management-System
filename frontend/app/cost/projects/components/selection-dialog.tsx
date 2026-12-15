"use client";

import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

export type SelectionOption = { id: string; label: string; hint?: string };

/** Pilih banyak item dengan checkbox; hasil akhirnya mengganti seluruh pilihan. */
export function SelectionDialog({
  title,
  description,
  options,
  initial,
  loading,
  error,
  emptyText,
  saving,
  onSave,
  onClose,
}: {
  title: string;
  description: string;
  options: SelectionOption[];
  initial: string[];
  loading: boolean;
  error?: string;
  emptyText: string;
  saving: boolean;
  onSave: (ids: string[]) => Promise<void>;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState(() => new Set(initial));
  const [query, setQuery] = useState("");
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((option) => `${option.label} ${option.hint ?? ""}`.toLowerCase().includes(q)) : options;
  }, [options, query]);

  const toggle = (id: string, checked: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {options.length > 6 && (
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ink-muted" />
            <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari" aria-label="Cari" className="h-9 pl-8" />
          </div>
        )}
        <div className="max-h-80 overflow-y-auto rounded-lg border border-neutral-border">
          {loading ? (
            <div className="space-y-2 p-3">
              <Skeleton className="h-8" />
              <Skeleton className="h-8" />
              <Skeleton className="h-8" />
            </div>
          ) : error ? (
            <p className="p-6 text-center text-sm text-danger">{error}</p>
          ) : visible.length === 0 ? (
            <p className="p-6 text-center text-sm text-ink-muted">{options.length === 0 ? emptyText : "Tidak ada yang cocok."}</p>
          ) : (
            visible.map((option) => (
              <label key={option.id} className="flex cursor-pointer items-center gap-3 border-b border-neutral-focus px-3 py-2.5 text-sm last:border-b-0 hover:bg-neutral-surface">
                <Checkbox checked={selected.has(option.id)} onCheckedChange={(checked) => toggle(option.id, checked === true)} />
                <span className="min-w-0">
                  <span className="block font-medium break-words text-ink">{option.label}</span>
                  {option.hint && <span className="block text-xs text-ink-muted">{option.hint}</span>}
                </span>
              </label>
            ))
          )}
        </div>
        <DialogFooter className="items-center sm:justify-between">
          <span className="text-xs text-ink-muted">{selected.size} dipilih</span>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Batal
            </Button>
            <Button
              type="button"
              disabled={saving || loading || Boolean(error)}
              onClick={async () => {
                try {
                  await onSave([...selected]);
                  onClose();
                } catch {
                  // Pesan error ditampilkan oleh mutation.
                }
              }}
              className="bg-primary text-white hover:bg-primary-hover"
            >
              {saving ? "Menyimpan..." : "Simpan"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
