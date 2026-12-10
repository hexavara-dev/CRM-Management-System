"use client";

import { Building2, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { ProjectImageDialog } from "../project-image-dialog";
import type { UnitDetail } from "./types";

export function UnitGallery({ unit }: { unit: UnitDetail }) {
  const [activeIndex, setActiveIndex] = useState(0);

  if (unit.images.length === 0) {
    return (
      <div className="flex h-[420px] items-center justify-center rounded-2xl bg-gradient-to-br from-[#e8f4ff] via-[#f5f9fc] to-[#e9eef5]">
        <div className="text-center">
          <Building2 className="mx-auto size-12 text-[#2695ff]/45" />
          <p className="mt-3 text-sm font-medium text-[#667085]">
            Foto unit belum tersedia
          </p>
        </div>
      </div>
    );
  }

  const multiple = unit.images.length > 1;
  const next = () =>
    setActiveIndex((current) =>
      current === unit.images.length - 1 ? 0 : current + 1,
    );
  const previous = () =>
    setActiveIndex((current) =>
      current === 0 ? unit.images.length - 1 : current - 1,
    );
  return (
    <div className="group relative h-[340px] overflow-hidden rounded-2xl bg-muted">
      <ProjectImageDialog
        title={`Unit ${unit.number}`}
        images={unit.images}
        className="block h-full w-full cursor-zoom-in"
      >
        <img
          src={unit.images[activeIndex]}
          alt={`Unit ${unit.number}`}
          className="h-full w-full object-contain"
        />
      </ProjectImageDialog>
      {multiple && (
        <>
          <button
            type="button"
            onClick={previous}
            aria-label="Foto sebelumnya"
            className="absolute left-3 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#344054] shadow-md transition hover:scale-105"
          >
            <ChevronLeft className="size-5" />
          </button>
          <button
            type="button"
            onClick={next}
            aria-label="Foto berikutnya"
            className="absolute right-3 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#344054] shadow-md transition hover:scale-105"
          >
            <ChevronRight className="size-5" />
          </button>
          <div className="pointer-events-none absolute bottom-3 right-3 rounded-lg bg-black/60 px-2.5 py-1 text-xs font-semibold text-white">
            {activeIndex + 1}/{unit.images.length}
          </div>
        </>
      )}
    </div>
  );
}
