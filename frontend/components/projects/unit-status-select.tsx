"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

/** Status unit yang boleh diatur dari hierarki; status lain mengikuti reservasi atau deal. */
export const MANUAL_UNIT_STATUSES = ["Available", "Sold", "Blocked"] as const;
export type ManualUnitStatus = (typeof MANUAL_UNIT_STATUSES)[number];

export const isManualUnitStatus = (status: string): status is ManualUnitStatus =>
  (MANUAL_UNIT_STATUSES as readonly string[]).includes(status);

const STYLE: Record<ManualUnitStatus, { pill: string; dot: string }> = {
  Available: { pill: "border-[#BBE5C8] bg-[#E7F8EC] text-success", dot: "bg-[#1E9E55]" },
  Sold: { pill: "border-[#F5C2C2] bg-danger-bg text-danger", dot: "bg-danger" },
  Blocked: { pill: "border-[#D9DEE5] bg-neutral-focus text-ink-secondary", dot: "bg-ink-tertiary" },
};

function StatusLabel({ status }: { status: ManualUnitStatus }) {
  return (
    <span className="flex items-center gap-2">
      <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", STYLE[status].dot)} />
      {status}
    </span>
  );
}

/** Dropdown status berwarna: hijau Available, merah Sold, abu-abu Blocked. */
export function UnitStatusSelect({
  value,
  onChange,
  label,
  className,
}: {
  value: ManualUnitStatus;
  onChange: (status: ManualUnitStatus) => void;
  /** Label aksesibilitas, mis. "Status unit G-12". */
  label: string;
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next as ManualUnitStatus)}>
      <SelectTrigger aria-label={label} className={cn("h-9 w-32 rounded-lg font-medium", STYLE[value].pill, className)}>
        <SelectValue>
          <StatusLabel status={value} />
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {MANUAL_UNIT_STATUSES.map((status) => (
          <SelectItem key={status} value={status}>
            <StatusLabel status={status} />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
