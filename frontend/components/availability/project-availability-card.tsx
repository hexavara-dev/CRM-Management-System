import {
  Building2,
  BriefcaseBusiness,
  House,
  MapPin,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { catalogCardSurface } from "@/components/catalog-card-style";
import { ProjectImageDialog } from "@/components/availability/project-image-dialog";
import { cn } from "@/lib/utils";
import { availabilityPath } from "./routes";
import type { ProjectAvailability } from "./types";

function availabilityLabel(project: ProjectAvailability) {
  if (project.total === 0) {
    return {
      label: "Belum ada unit",
      className: "bg-slate-100 text-slate-600",
    };
  }
  if (project.available > 0) {
    return { label: "Tersedia", className: "bg-emerald-50 text-emerald-700" };
  }
  if (project.processing > 0 || project.reserved > 0) {
    return { label: "Dalam proses", className: "bg-blue-50 text-blue-700" };
  }
  if (project.sold === project.total) {
    return { label: "Terjual", className: "bg-rose-50 text-rose-700" };
  }
  return { label: "Tidak tersedia", className: "bg-slate-100 text-slate-600" };
}

function Metric({
  label,
  value,
  dotClassName,
  icon: Icon,
}: {
  label: string;
  value: number;
  dotClassName?: string;
  icon?: LucideIcon;
}) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5">
        {Icon ? (
          <Icon className="size-4 shrink-0 text-[#182B49]" strokeWidth={2} />
        ) : (
          <span
            className={cn("size-1.5 shrink-0 rounded-full", dotClassName)}
          />
        )}
        <span className="truncate text-sm font-bold tabular-nums text-[#1D2939]">
          {value.toLocaleString("id-ID")}
        </span>
      </div>
      <p className="mt-0.5 truncate text-[10px] text-[#667085]">{label}</p>
    </div>
  );
}

function formatCompactRupiah(value: number) {
  if (value >= 1_000_000_000) return `Rp ${value / 1_000_000_000} M`;
  if (value >= 1_000_000) return `Rp ${value / 1_000_000} Jt`;
  if (value >= 1_000) return `Rp ${value / 1_000} Rb`;
  return `Rp ${value.toLocaleString("id-ID")}`;
}

function formatPriceRange(project: ProjectAvailability) {
  if (project.minPrice === null || project.maxPrice === null) {
    return "Harga belum diatur";
  }
  if (project.minPrice === project.maxPrice) {
    return formatCompactRupiah(project.minPrice);
  }
  return `${formatCompactRupiah(project.minPrice)} - ${formatCompactRupiah(project.maxPrice)}`;
}

export function ProjectAvailabilityCard({
  project,
}: {
  project: ProjectAvailability;
}) {
  const status = availabilityLabel(project);
  const committed = project.processing + project.reserved;

  return (
    <article className={cn("group flex h-full min-w-0 flex-col", catalogCardSurface)}>
      <div className="relative aspect-[16/7] overflow-hidden bg-[#EEF5FA]">
        <ProjectImageDialog
          title={project.name}
          images={project.images}
          className="absolute inset-0 block size-full cursor-zoom-in text-left"
        >
          {project.image ? (
            <Image
              src={project.image}
              alt={project.name}
              fill
              unoptimized
              className="object-cover transition duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center bg-[linear-gradient(135deg,#E9F5FF,#DCEBF8)]">
              <Building2 className="size-10 text-[#72B7E4]" strokeWidth={1.5} />
            </div>
          )}
        </ProjectImageDialog>
        <span
          className={cn(
            "absolute top-3 left-3 rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-sm",
            status.className,
          )}
        >
          <span className="mr-1 inline-block size-1.5 rounded-full bg-current align-[1px]" />
          {status.label}
        </span>
      </div>

      <Link href={availabilityPath(project.code)} className="flex min-h-0 flex-1 flex-col p-4">
        <div className="flex items-start gap-2">
          <h2 className="min-w-0 flex-1 truncate text-[15px] font-bold text-[#182B49] group-hover:text-[#0878D1]">
            {project.name}
          </h2>
          {project.integrity?.status === "degraded" && (
            <TriangleAlert
              className="mt-0.5 size-4 shrink-0 text-amber-500"
              aria-label="Struktur hierarchy perlu diperiksa"
            />
          )}
        </div>

        <p className="mt-1.5 flex min-h-4 flex-wrap items-start gap-x-2 gap-y-1 text-[11px] text-[#667085]">
          <MapPin className="mt-0.5 size-3 shrink-0 text-[#557391]" />
          <span>
            {project.location || "Lokasi belum diatur"}
          </span>
          {project.companyName && (
            <>
              <span aria-hidden className="h-4 border-l border-[#98A2B3]" />
              <span className="inline-flex items-center gap-1">
                <BriefcaseBusiness className="size-3 shrink-0 text-[#557391]" />
                <span>{project.companyName}</span>
              </span>
            </>
          )}
        </p>

        <div className="mt-4 grid grid-cols-4 gap-2 border-y border-[#EEF2F6] py-3">
          <Metric label="Unit" value={project.total} icon={House} />
          <Metric
            label="Tersedia"
            value={project.available}
            dotClassName="bg-[#16A34A]"
          />
          <Metric
            label="Reservasi"
            value={committed}
            dotClassName="bg-[#F59E0B]"
          />
          <Metric
            label="Terjual"
            value={project.sold}
            dotClassName="bg-[#F05252]"
          />
        </div>

        <div className="mt-3 flex items-end justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-medium text-[#667085]">
              Rentang Harga
            </p>
            <p className="mt-0.5 truncate text-sm font-bold text-[#0878D1]">
              {formatPriceRange(project)}
            </p>
          </div>
          <span className="shrink-0 rounded-full border border-[#C9E2F5] bg-[#F6FBFF] px-3 py-1.5 text-[11px] font-semibold text-[#0878D1]">
            {project.typeCount > 0
              ? `${project.typeCount} Tipe Produk`
              : "Belum ada tipe"}
          </span>
        </div>
      </Link>
    </article>
  );
}
