"use client";

import { Download, ExternalLink, FileText } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { presentationKind, type ProjectPresentation } from "@/lib/presentation";

/** Popup presentasi project: pratinjau PDF/gambar, atau tombol unduh untuk format lain. */
export function PresentationDialog({
  open,
  onOpenChange,
  projectName,
  presentation,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectName: string;
  presentation: ProjectPresentation | null;
}) {
  const kind = presentation ? presentationKind(presentation) : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] gap-3 overflow-hidden sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Presentasi {projectName}</DialogTitle>
          <DialogDescription className="truncate">
            {presentation?.name ?? "Materi presentasi project untuk calon pembeli."}
          </DialogDescription>
        </DialogHeader>

        {!presentation ? (
          <p className="py-10 text-center text-sm text-[#667085]">
            File presentasi belum diunggah.
          </p>
        ) : (
          <>
            {kind === "pdf" && (
              <iframe
                src={presentation.url}
                title={`Presentasi ${projectName}`}
                className="h-[65vh] w-full rounded-lg border border-[#D9E0E7] bg-[#F8FAFC]"
              />
            )}
            {kind === "image" && (
              <div className="max-h-[65vh] overflow-auto rounded-lg border border-[#D9E0E7] bg-[#F8FAFC] p-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- URL storage backend, bukan aset statis. */}
                <img
                  src={presentation.url}
                  alt={`Presentasi ${projectName}`}
                  className="mx-auto h-auto max-w-full"
                />
              </div>
            )}
            {kind === "other" && (
              <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-[#D9E0E7] bg-[#F8FAFC] py-12 text-center">
                <FileText className="size-10 text-[#1980C0]" />
                <p className="max-w-sm text-sm text-[#475467]">
                  Format ini tidak bisa dipratinjau di browser. Unduh berkas untuk membukanya.
                </p>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              {kind !== "other" && (
                <Button asChild variant="outline" size="sm" className="gap-2">
                  <a href={presentation.url} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="size-4" />
                    Buka di tab baru
                  </a>
                </Button>
              )}
              <Button asChild size="sm" className="gap-2">
                <a href={presentation.url} download={presentation.name}>
                  <Download className="size-4" />
                  Unduh
                </a>
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
