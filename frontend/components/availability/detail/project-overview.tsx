"use client";

import { Building2, ChevronLeft, ChevronRight } from "lucide-react";
import Image from "next/image";
import { useState } from "react";

import { RichTextContent } from "@/app/projects/create/rich-text";
import { FacilityIcon } from "@/components/projects/facility-icon";
import { ProjectImageDialog } from "@/components/availability/project-image-dialog";
import type { ProjectAvailabilityDetail } from "./types";

const formatPercent = (value: number, total: number) =>
  total ? `${((value / total) * 100).toFixed(1)}%` : "0%";

function ProjectImageGallery({
  project,
}: {
  project: ProjectAvailabilityDetail;
}) {
  const images = [
    ...new Set(
      [project.image, ...project.images].filter((image): image is string =>
        Boolean(image),
      ),
    ),
  ];
  const [activeIndex, setActiveIndex] = useState(0);
  const activeImage = images[activeIndex] ?? images[0];
  const multiple = images.length > 1;
  const visibleImages = images.slice(0, 6);
  const hiddenCount = Math.max(0, images.length - visibleImages.length);

  const previous = () =>
    setActiveIndex((current) =>
      current === 0 ? images.length - 1 : current - 1,
    );
  const next = () =>
    setActiveIndex((current) =>
      current === images.length - 1 ? 0 : current + 1,
    );

  return (
    <section
      className={
        multiple
          ? "grid h-full min-h-[320px] grid-rows-[minmax(0,1fr)_56px] gap-2"
          : "h-full"
      }
    >
      <div className="group relative h-full min-h-52 overflow-hidden rounded-xl bg-[#EEF5FA]">
        <ProjectImageDialog
          title={project.name}
          images={images}
          className="absolute inset-0 block size-full cursor-zoom-in text-left"
        >
          {activeImage ? (
            <Image
              src={activeImage}
              alt={`${project.name} - foto ${activeIndex + 1}`}
              fill
              unoptimized
              className="object-cover transition-opacity duration-200"
            />
          ) : (
            <div className="absolute inset-0 grid place-items-center bg-[linear-gradient(135deg,#E9F5FF,#DCEBF8)]">
              <Building2 className="size-12 text-[#72B7E4]" strokeWidth={1.5} />
            </div>
          )}
        </ProjectImageDialog>

        {multiple && (
          <>
            <button
              type="button"
              onClick={previous}
              aria-label="Tampilkan foto proyek sebelumnya"
              className="absolute top-1/2 left-3 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-[#1980C0] shadow-md transition hover:scale-105 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1980C0]"
            >
              <ChevronLeft className="size-4" />
            </button>
            <button
              type="button"
              onClick={next}
              aria-label="Tampilkan foto proyek berikutnya"
              className="absolute top-1/2 right-3 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-[#1980C0] shadow-md transition hover:scale-105 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1980C0]"
            >
              <ChevronRight className="size-4" />
            </button>
          </>
        )}
      </div>

      {multiple && (
        <div className="grid grid-cols-6 gap-2">
          {visibleImages.map((image, index) => {
            const showRemaining = index === 5 && hiddenCount > 0;
            return (
              <button
                type="button"
                key={`${image}-${index}`}
                onClick={() => setActiveIndex(index)}
                aria-label={`Pilih foto proyek ${index + 1}`}
                aria-pressed={activeIndex === index}
                className={`relative min-w-0 overflow-hidden rounded-lg border bg-[#EEF5FA] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1980C0] focus-visible:ring-offset-1 ${
                  activeIndex === index
                    ? "border-[#1980C0] ring-1 ring-[#1980C0]"
                    : "border-[#DCE8F3] hover:border-[#7BBEFF]"
                }`}
              >
                <Image
                  src={image}
                  alt={`${project.name} - thumbnail ${index + 1}`}
                  fill
                  unoptimized
                  className="object-cover"
                />
                {showRemaining && (
                  <span className="absolute inset-0 grid place-items-center bg-[#172B4D]/65 px-1 text-center text-[10px] leading-tight font-bold text-white">
                    +{hiddenCount} Foto
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

function AvailabilityDonut({
  project,
}: { project: ProjectAvailabilityDetail }) {
  const hasMultipleImages = new Set(
    [project.image, ...project.images].filter((image): image is string =>
      Boolean(image),
    ),
  ).size > 1;
  const reserved = project.reserved + project.processing;
  const availableEnd = project.totalUnits
    ? (project.available / project.totalUnits) * 100
    : 0;
  const reservedEnd =
    availableEnd +
    (project.totalUnits ? (reserved / project.totalUnits) * 100 : 0);
  const soldEnd =
    reservedEnd +
    (project.totalUnits ? (project.sold / project.totalUnits) * 100 : 0);
  const background = project.totalUnits
    ? `conic-gradient(#16A34A 0 ${availableEnd}%, #F59E0B ${availableEnd}% ${reservedEnd}%, #F05252 ${reservedEnd}% ${soldEnd}%, #98A2B3 ${soldEnd}% 100%)`
    : "#E4E7EC";

  const rows = [
    { label: "Tersedia", value: project.available, color: "bg-[#16A34A]" },
    { label: "Reservasi", value: reserved, color: "bg-[#F59E0B]" },
    { label: "Terjual", value: project.sold, color: "bg-[#F05252]" },
  ];

  return (
    <section
      className={`rounded-xl border border-[#E1EAF3] bg-white p-4 ${
        hasMultipleImages ? "flex h-full flex-col" : ""
      }`}
    >
      <h2 className="text-sm font-bold text-[#182B49]">Ringkasan Unit</h2>
      <div
        className={
          hasMultipleImages
            ? "mt-4 flex flex-1 flex-col justify-center gap-4"
            : "mt-4 flex items-center gap-4"
        }
      >
        <div
          role="img"
          aria-label={`Diagram ketersediaan dari ${project.totalUnits} unit`}
          className={`relative grid shrink-0 place-items-center rounded-full ${
            hasMultipleImages ? "size-36 self-center" : "size-28"
          }`}
          style={{ background }}
        >
          <div className="flex size-[72%] flex-col items-center justify-center rounded-full bg-white text-center">
            <strong className="text-xl leading-none font-bold tabular-nums text-[#182B49]">
              {project.totalUnits.toLocaleString("id-ID")}
            </strong>
            <span className="mt-1 text-[10px] leading-none font-medium text-[#667085]">
              Unit
            </span>
          </div>
        </div>
        <ul
          className={
            hasMultipleImages
              ? "mx-auto w-full max-w-56 space-y-2"
              : "min-w-0 flex-1 space-y-2"
          }
        >
          {rows.map((row) => (
            <li
              key={row.label}
              className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 text-[11px]"
            >
              <span className={`size-2 rounded-full ${row.color}`} />
              <span className="text-[#475467]">{row.label}</span>
              <span className="whitespace-nowrap font-semibold tabular-nums text-[#182B49]">
                {row.value.toLocaleString("id-ID")} (
                {formatPercent(row.value, project.totalUnits)})
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function ProjectAvailabilityOverview({
  project,
}: {
  project: ProjectAvailabilityDetail;
}) {
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.12fr)_minmax(260px,.88fr)_minmax(300px,.92fr)]">
      <ProjectImageGallery project={project} />

      <section className="rounded-xl border border-[#E1EAF3] bg-white p-4">
        <h2 className="text-sm font-bold text-[#182B49]">Tentang Produk</h2>
        {project.description ? (
          <RichTextContent
            value={project.description}
            className="mt-2 line-clamp-4 text-[11px] leading-[1.55] text-[#475467]"
          />
        ) : (
          <p className="mt-2 text-[11px] leading-[1.55] text-[#667085]">
            Deskripsi produk belum ditambahkan.
          </p>
        )}

        <div className="mt-4 border-t border-[#EEF2F6] pt-3">
          <h3 className="text-xs font-semibold text-[#182B49]">Fasilitas</h3>
          {project.facilities.length ? (
            <ul className="mt-2 grid grid-cols-2 gap-x-2 gap-y-2">
              {project.facilities.map((facility) => (
                <li
                  key={facility.id}
                  className="flex min-w-0 items-center gap-1.5 text-[10px] text-[#475467]"
                >
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-[#EEF7FF] text-[#1980C0]">
                    <FacilityIcon
                      iconKey={facility.iconKey}
                      className="size-3.5"
                    />
                  </span>
                  <span className="line-clamp-2 min-w-0 break-words">{facility.name}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-[10px] text-[#667085]">
              Belum ada fasilitas.
            </p>
          )}
        </div>
      </section>

      <AvailabilityDonut project={project} />
    </div>
  );
}
