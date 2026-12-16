import Link from "next/link";
import { unitPath } from "../routes";
import { formatRupiah, formatUnitType } from "./format";
import type { ClusterUnit } from "./types";
import { UnitBlockBadge, UnitStatusBadge } from "./unit-badges";

export function ClusterUnitCard({
  unit,
  availabilityId,
  clusterId,
}: {
  unit: ClusterUnit;
  availabilityId: string;
  clusterId: string;
}) {
  const sold = unit.status === "sold";
  const reserved = unit.status === "reserved";
  const blocked = unit.status === "blocked";
  const typeLabel = unit.variant?.trim()
    ? `${formatUnitType(unit.type)} - ${unit.variant.trim()}`
    : formatUnitType(unit.type);
  return (
    <Link
      href={unitPath(availabilityId, clusterId, unit.id)}
      className={`relative overflow-hidden rounded-xl border border-[#e6eaf0] text-left transition hover:-translate-y-0.5 hover:shadow-sm ${sold ? "unit-sold-pattern" : reserved ? "unit-reserved-pattern border-[#fde2c8]" : blocked ? "unit-blocked-pattern border-[#dfe3ea]" : "bg-white"}`}
    >
      <div className="relative z-10 p-3.5">
        <div className="flex flex-wrap items-start gap-1.5">
          <UnitStatusBadge status={unit.status} />
          <UnitBlockBadge block={unit.location} level={unit.locationLevel} />
        </div>
        <h3 className="mt-2.5 break-words text-[15px] leading-tight font-bold text-[#111827]">
          {unit.code}
        </h3>
        <p className="mt-1 break-words text-xs leading-snug font-medium text-[#475467]">
          {typeLabel}
        </p>
        <div className="mt-2.5 border-t border-[#e9edf1] pt-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <p
              className={`break-words text-sm font-semibold ${sold ? "text-[#667085] line-through" : "text-[#111827]"}`}
            >
              {formatRupiah(unit.price)}
            </p>
            {unit.discount && !sold && (
              <span className="flex size-5 items-center justify-center rounded bg-[#20be43] text-[10px] font-bold text-white">
                %
              </span>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}
