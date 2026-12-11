import { cn } from "@/lib/utils";
import type { AdjustmentStatus, UnitStatus } from "@/hooks/use-unit-prices";

const UNIT_STYLE: Record<UnitStatus, string> = {
  AVAILABLE: "border-warning text-warning bg-warning-bg",
  RESERVED: "border-primary text-primary bg-primary-surface",
  BOOKED: "border-[#7C5CD6] text-[#7C5CD6] bg-[#F1ECFF]",
  SOLD: "border-success text-success bg-success-bg",
  BLOCKED: "border-ink-muted text-ink-muted bg-neutral-focus",
};

export const UNIT_STATUS_LABEL: Record<UnitStatus, string> = {
  AVAILABLE: "Available",
  RESERVED: "Reserved",
  BOOKED: "Booked",
  SOLD: "Sold",
  BLOCKED: "Blocked",
};

const ADJUSTMENT_STYLE: Record<AdjustmentStatus, string> = {
  PENDING: "border-warning text-warning bg-warning-bg",
  APPROVED: "border-success text-success bg-success-bg",
  REJECTED: "border-danger text-danger bg-danger-bg",
};

const ADJUSTMENT_LABEL: Record<AdjustmentStatus, string> = {
  PENDING: "Menunggu",
  APPROVED: "Disetujui",
  REJECTED: "Ditolak",
};

const base = "inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium";

export function UnitStatusBadge({ status }: { status: UnitStatus }) {
  return <span className={cn(base, UNIT_STYLE[status])}>{UNIT_STATUS_LABEL[status]}</span>;
}

export function AdjustmentStatusBadge({ status }: { status: AdjustmentStatus }) {
  return <span className={cn(base, ADJUSTMENT_STYLE[status])}>{ADJUSTMENT_LABEL[status]}</span>;
}
