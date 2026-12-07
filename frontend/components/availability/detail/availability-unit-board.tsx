import { ExternalLink, House, Layers3, MapPinned, Ruler, Tag } from "lucide-react";
import Link from "next/link";

import { unitPath } from "@/components/availability/routes";
import { formatRupiah, formatUnitType } from "@/components/availability/cluster/format";
import type { ClusterUnit } from "@/components/availability/cluster/types";

const statusStyles: Record<ClusterUnit["status"], string> = {
  available: "border-emerald-300 bg-emerald-100 text-emerald-900",
  processing: "border-sky-300 bg-sky-100 text-sky-900",
  reserved: "border-amber-300 bg-amber-100 text-amber-900",
  sold: "border-rose-300 bg-rose-100 text-rose-900",
  blocked: "border-slate-300 bg-slate-200 text-slate-700",
};

const statusLabel: Record<ClusterUnit["status"], string> = {
  available: "Available",
  processing: "Processing",
  reserved: "Reserved",
  sold: "Sold",
  blocked: "Blocked",
};

export function AvailabilityUnitBoard({
  units,
  availabilityId,
  clusterId,
  siteplanImage,
}: {
  units: ClusterUnit[];
  availabilityId: string;
  clusterId: string;
  siteplanImage: string | null;
}) {
  const selected = units[0];

  if (!selected) return null;

  const typeLabel = selected.variant?.trim()
    ? `${formatUnitType(selected.type)} - ${selected.variant.trim()}`
    : formatUnitType(selected.type);

  return (
    <div className="mt-4 grid gap-3 xl:grid-cols-[minmax(0,1fr)_300px]">
      <div className="min-w-0 rounded-xl border border-[#D9E8F7] bg-[#F8FBFF] p-2.5">
        <div className="relative min-h-[320px] overflow-hidden rounded-lg border border-[#DCE8F3] bg-[#F8FBFF]">
          {siteplanImage ? (
            <img
              src={siteplanImage}
              alt="Siteplan proyek"
              className="absolute inset-0 size-full object-contain"
            />
          ) : (
            <div className="grid min-h-[320px] place-items-center px-6 text-center text-xs text-[#667085]">
              Siteplan belum tersedia untuk proyek ini.
            </div>
          )}
        </div>
        <p className="mt-2 px-1 text-[10px] text-[#667085]">
          Posisi overlay unit akan mengikuti denah setelah koordinatnya diatur.
        </p>
      </div>

      <aside className="rounded-xl border border-[#D9E8F7] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.03)]">
        <div className="flex items-start justify-between gap-3 border-b border-[#EDF2F7] pb-3">
          <h3 className="text-lg font-bold text-[#182B49]">{selected.code}</h3>
          <span className={`rounded-full border px-2 py-1 text-[10px] font-semibold ${statusStyles[selected.status]}`}>
            {statusLabel[selected.status]}
          </span>
        </div>
        <dl className="mt-3 divide-y divide-[#EDF2F7] text-xs">
          <div className="flex items-center justify-between gap-3 py-2">
            <dt className="inline-flex items-center gap-2 text-[#667085]"><MapPinned className="size-3.5" /> Cluster</dt>
            <dd className="font-semibold text-[#344054]">{selected.cluster}</dd>
          </div>
          <div className="flex items-center justify-between gap-3 py-2">
            <dt className="inline-flex items-center gap-2 text-[#667085]"><Layers3 className="size-3.5" /> Blok</dt>
            <dd className="font-semibold text-[#344054]">{selected.block}</dd>
          </div>
          <div className="flex items-start justify-between gap-3 py-2">
            <dt className="inline-flex items-center gap-2 text-[#667085]"><House className="size-3.5" /> Tipe</dt>
            <dd className="max-w-[58%] text-right font-semibold text-[#344054]">{typeLabel}</dd>
          </div>
          <div className="flex items-center justify-between gap-3 py-2">
            <dt className="inline-flex items-center gap-2 text-[#667085]"><Ruler className="size-3.5" /> Luas Bangunan</dt>
            <dd className="font-semibold text-[#344054]">{selected.buildingArea}</dd>
          </div>
          <div className="flex items-center justify-between gap-3 py-2">
            <dt className="inline-flex items-center gap-2 text-[#667085]"><Ruler className="size-3.5" /> Luas Tanah</dt>
            <dd className="font-semibold text-[#344054]">{selected.landArea}</dd>
          </div>
          <div className="flex items-center justify-between gap-3 py-2">
            <dt className="inline-flex items-center gap-2 text-[#667085]"><Tag className="size-3.5" /> Harga</dt>
            <dd className="font-semibold text-[#344054]">{formatRupiah(selected.price)}</dd>
          </div>
        </dl>
        <Link
          href={unitPath(availabilityId, clusterId, selected.id)}
          className="mt-4 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-[#1980C0] text-xs font-semibold text-[#1980C0] transition hover:bg-[#EEF7FF]"
        >
          <ExternalLink className="size-3.5" />
          Lihat Detail Unit
        </Link>
      </aside>
    </div>
  );
}
