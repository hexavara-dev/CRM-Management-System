"use client";

import { Archive, Loader2, Save } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Textarea } from "@/components/ui/textarea";
import type { ArchiveCategory } from "@/hooks/use-lead-archive";
import { useSelectableArchiveCategories } from "@/hooks/use-lead-archive-categories";

const MAX_REASON = 500;

type CategoryDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialCategory?: ArchiveCategory;
  initialReason?: string | null;
  onSave: (category: ArchiveCategory, reason: string) => Promise<void>;
  saving: boolean;
};

/** Dialog ubah kategori arsip, bergaya sama dengan dialog form Lead dan Visit. */
export function CategoryDialog({ open, onOpenChange, ...props }: CategoryDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !props.saving && onOpenChange(next)}>
      <DialogContent className="flex w-[calc(100vw-2rem)] max-w-none flex-col gap-0 overflow-hidden rounded-2xl border border-[#D6E4FF] bg-[#FBFCFF] p-0 shadow-2xl sm:max-w-lg">
        <DialogHeader className="border-b border-[#DCE7F8] bg-[linear-gradient(110deg,#F7FAFF_0%,#FFFFFF_72%)] px-6 py-5 pr-14">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF2FF] text-[#0B63F6] shadow-sm">
              <Archive className="size-5" />
            </span>
            <div>
              <DialogTitle className="text-xl font-bold tracking-tight text-[#121B41]">Ubah Kategori Arsip</DialogTitle>
              <DialogDescription className="mt-1 text-xs text-[#667085]">Kategori wajib dipilih. Alasan bersifat opsional.</DialogDescription>
            </div>
          </div>
        </DialogHeader>
        {/* Isi dipasang ulang tiap dialog dibuka agar nilai awal selalu segar. */}
        {open && <CategoryForm onCancel={() => onOpenChange(false)} {...props} />}
      </DialogContent>
    </Dialog>
  );
}

function CategoryForm({ initialCategory, initialReason, onSave, saving, onCancel }: Omit<CategoryDialogProps, "open" | "onOpenChange"> & { onCancel: () => void }) {
  const categories = useSelectableArchiveCategories();
  const [picked, setPicked] = useState<ArchiveCategory | undefined>(initialCategory);
  // Kategori awal yang kini nonaktif/sistem diganti kategori aktif pertama.
  const category = categories.options.some((option) => option.id === picked) ? picked : categories.options[0]?.id;
  const [reason, setReason] = useState(initialReason ?? "");

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (category) void onSave(category, reason);
      }}
    >
      <div className="grid gap-4 px-6 py-5">
        <div className="grid gap-1.5">
          <Label className="text-xs font-semibold text-[#344054]">
            Kategori <span className="text-destructive">*</span>
          </Label>
          <SearchableSelect
            value={category}
            onChange={(next) => next && setPicked(next)}
            options={categories.options.map((option) => ({ value: option.id, label: option.name }))}
            loading={categories.isLoading}
            placeholder={categories.isLoading ? "Memuat kategori..." : categories.options.length ? "Pilih kategori" : "Belum ada kategori aktif"}
            searchPlaceholder="Cari kategori..."
            disabled={saving}
            triggerClassName="h-10 w-full bg-white text-sm"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="archive-reason" className="text-xs font-semibold text-[#344054]">Alasan</Label>
          <Textarea
            id="archive-reason"
            value={reason}
            maxLength={MAX_REASON}
            disabled={saving}
            onChange={(event) => setReason(event.target.value)}
            className="min-h-24 bg-white text-sm"
            placeholder="Contoh: nomor tidak aktif"
          />
          <span className="text-right text-xs text-muted-foreground tabular-nums">{reason.length}/{MAX_REASON}</span>
        </div>
      </div>
      <DialogFooter className="mx-0 mb-0 rounded-none border-t border-[#DCE7F8] bg-white px-6 py-3">
        <Button type="button" variant="outline" className="border-[#C9D9F3]" disabled={saving} onClick={onCancel}>
          Batal
        </Button>
        <Button type="submit" className="bg-[#0B63F6] px-5 hover:bg-[#0755D6]" disabled={saving || !category}>
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          {saving ? "Menyimpan..." : "Simpan"}
        </Button>
      </DialogFooter>
    </form>
  );
}
