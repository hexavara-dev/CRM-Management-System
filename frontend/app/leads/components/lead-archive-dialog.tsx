"use client";

import { Archive, Loader2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Textarea } from "@/components/ui/textarea";
import type { ArchiveCategory } from "@/hooks/use-lead-archive";

const MAX_REASON = 500;
const CATEGORY_OPTIONS: { value: ArchiveCategory; label: string }[] = [
  { value: "NOT_RESPOND", label: "Not Respond" },
  { value: "INVALID", label: "Invalid" },
  { value: "NOT_QUALIFIED", label: "Not Qualified" },
];

type LeadArchiveDialogProps = {
  open: boolean;
  leadName?: string;
  isSubmitting: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: { category: ArchiveCategory; reason?: string }) => Promise<void>;
};

/** Dialog arsipkan Lead, bergaya sama dengan dialog Ubah Kategori Arsip. */
export function LeadArchiveDialog({ open, leadName, isSubmitting, onOpenChange, onSubmit }: LeadArchiveDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="flex w-[calc(100vw-2rem)] max-w-none flex-col gap-0 overflow-hidden rounded-2xl border border-[#FAD7D4] bg-[#FFFCFC] p-0 shadow-2xl sm:max-w-lg">
        <DialogHeader className="border-b border-[#F6DEDB] bg-[linear-gradient(110deg,#FFF6F5_0%,#FFFFFF_72%)] px-6 py-5 pr-14">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#FEE4E2] text-[#D92D20] shadow-sm">
              <Archive className="size-5" />
            </span>
            <div>
              <DialogTitle className="text-xl font-bold tracking-tight text-[#121B41]">Arsipkan Lead</DialogTitle>
              <DialogDescription className="mt-1 text-xs text-[#667085]">
                {leadName ? <span className="font-semibold text-[#344054]">{leadName}</span> : "Lead"} akan disembunyikan dari daftar
                aktif. Aktivitas dan dokumen tetap tersimpan.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>
        {/* Dipasang ulang tiap dibuka agar isian selalu kosong. */}
        {open && <ArchiveForm isSubmitting={isSubmitting} onCancel={() => onOpenChange(false)} onSubmit={async (input) => {
          await onSubmit(input);
          onOpenChange(false);
        }} />}
      </DialogContent>
    </Dialog>
  );
}

function ArchiveForm({
  isSubmitting,
  onCancel,
  onSubmit,
}: {
  isSubmitting: boolean;
  onCancel: () => void;
  onSubmit: (input: { category: ArchiveCategory; reason?: string }) => Promise<void>;
}) {
  const [category, setCategory] = useState<ArchiveCategory>("NOT_RESPOND");
  const [reason, setReason] = useState("");

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        // Gagal simpan sudah ditampilkan oleh pemanggil; dialog tetap terbuka.
        onSubmit({ category, reason: reason.trim() || undefined }).catch(() => undefined);
      }}
    >
      <div className="grid gap-4 px-6 py-5">
        <div className="grid gap-1.5">
          <Label className="text-xs font-semibold text-[#344054]">
            Kategori Arsip <span className="text-destructive">*</span>
          </Label>
          <SearchableSelect
            value={category}
            onChange={(next) => next && setCategory(next as ArchiveCategory)}
            options={CATEGORY_OPTIONS}
            placeholder="Pilih kategori"
            searchPlaceholder="Cari kategori..."
            clearable={false}
            disabled={isSubmitting}
            triggerClassName="h-10 w-full bg-white text-sm"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="lead-archive-reason" className="text-xs font-semibold text-[#344054]">Alasan</Label>
          <Textarea
            id="lead-archive-reason"
            value={reason}
            maxLength={MAX_REASON}
            disabled={isSubmitting}
            onChange={(event) => setReason(event.target.value)}
            className="min-h-24 bg-white text-sm"
            placeholder="Contoh: nomor tidak aktif"
          />
          <span className="text-right text-xs text-muted-foreground tabular-nums">{reason.length}/{MAX_REASON}</span>
        </div>
      </div>
      <DialogFooter className="mx-0 mb-0 rounded-none border-t border-[#F6DEDB] bg-white px-6 py-3">
        <Button type="button" variant="outline" disabled={isSubmitting} onClick={onCancel}>
          Batal
        </Button>
        <Button type="submit" variant="destructive" className="px-5" disabled={isSubmitting}>
          {isSubmitting ? <Loader2 className="size-4 animate-spin" /> : <Archive className="size-4" />}
          {isSubmitting ? "Mengarsipkan..." : "Arsipkan"}
        </Button>
      </DialogFooter>
    </form>
  );
}
