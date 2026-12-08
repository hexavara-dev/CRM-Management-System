"use client";

import type { ReactNode } from "react";
import { useState } from "react";

import { Building2 } from "lucide-react";

import { PhotoGalleryDialog } from "@/components/projects/photo-gallery-dialog";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

export function ProjectImageDialog({
  title,
  images,
  children,
  className,
}: {
  title: string;
  images: string[];
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const photos = [...new Set(images.filter(Boolean))].map((url, index) => ({
    key: `${url}-${index}`,
    url,
  }));

  return (
    <>
      <button
        type="button"
        aria-label={`Lihat foto ${title}`}
        onClick={() => setOpen(true)}
        className={className}
      >
        {children}
      </button>

      {open && photos.length > 0 ? (
        <PhotoGalleryDialog
          title={title}
          photos={photos}
          onClose={() => setOpen(false)}
        />
      ) : null}

      {open && photos.length === 0 ? (
        <Dialog open onOpenChange={(nextOpen) => !nextOpen && setOpen(false)}>
          <DialogContent className="max-w-md bg-white text-[#1f1f1f]">
            <DialogTitle>Foto {title}</DialogTitle>
            <DialogDescription className="sr-only">
              Informasi foto proyek
            </DialogDescription>
            <div className="flex min-h-52 flex-col items-center justify-center rounded-lg border border-dashed border-[#DCE8F3] bg-[#F8FBFE] px-6 text-center">
              <Building2 className="size-12 text-[#72B7E4]" strokeWidth={1.5} />
              <p className="mt-3 text-sm font-medium text-[#475467]">
                Belum ada foto proyek
              </p>
              <p className="mt-1 text-xs text-[#667085]">
                Foto proyek belum diunggah.
              </p>
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
