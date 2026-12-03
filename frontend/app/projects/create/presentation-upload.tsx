"use client";

import { FileText, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  formatFileSize,
  preparePresentationFile,
  PRESENTATION_ACCEPT,
  PRESENTATION_HINT,
} from "@/lib/presentation";

/** Input berkas presentasi: pilih, ganti, atau hapus. File baru ditahan di state sampai form disimpan. */
export function PresentationUpload({
  file,
  existingName,
  onSelect,
  onClear,
}: {
  file?: File;
  /** Nama berkas yang sudah tersimpan di server (mode edit). */
  existingName?: string | null;
  onSelect: (file: File) => void;
  onClear: () => void;
}) {
  const name = file?.name ?? existingName;

  const choose = (input: HTMLInputElement) => {
    const picked = input.files?.[0];
    input.value = "";
    if (!picked) return;
    const result = preparePresentationFile(picked);
    if ("error" in result) {
      toast.error(result.error);
      return;
    }
    onSelect(result.file);
  };

  return (
    <div className="space-y-2">
      {name ? (
        <div className="flex items-center gap-3 rounded-lg border border-[#D9E0E7] bg-white p-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-md bg-[#E8F4FF] text-[#1980C0]">
            <FileText className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-[#182B49]" title={name}>{name}</p>
            <p className="text-[11px] text-[#667085]">
              {file ? `${formatFileSize(file.size)} · belum disimpan` : "Tersimpan"}
            </p>
          </div>
          <label className="inline-flex h-8 cursor-pointer items-center rounded-md border border-[#D9E0E7] px-3 text-xs font-medium text-[#344054] transition hover:bg-[#F5FAFE] focus-within:ring-2 focus-within:ring-[#1980C0]/30">
            Ganti
            <Input type="file" accept={PRESENTATION_ACCEPT} className="sr-only" onChange={(event) => choose(event.target)} />
          </label>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClear}
            aria-label="Hapus berkas presentasi"
            className="size-8 text-[#D64545] hover:bg-[#FEF3F2] hover:text-[#D64545]"
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      ) : (
        <label className="flex h-24 w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#9CA3AF] bg-white text-xs text-[#6B6B6B] transition hover:border-[#1980C0] hover:text-[#1980C0] focus-within:ring-2 focus-within:ring-[#1980C0]/30">
          <Upload className="size-5" />
          <span>Pilih file presentasi</span>
          <Input type="file" accept={PRESENTATION_ACCEPT} className="sr-only" onChange={(event) => choose(event.target)} />
        </label>
      )}
      <p className="text-[10px] text-[#6b6b6b]">{PRESENTATION_HINT}</p>
    </div>
  );
}
