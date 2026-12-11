import { COST_PROJECT_STATUS_LABEL, type CostProjectStatus } from "@/hooks/use-cost-projects";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const VARIANT: Record<CostProjectStatus, "info" | "success" | "neutral" | "danger" | "warning" | undefined> = {
  ONGOING: "info",
  FINISH: "success",
  CLOSED: "neutral",
  MAINTENANCE: undefined,
  CANCELED: "danger",
  HOLD: "warning",
};

export function ProjectStatusBadge({ status }: { status: CostProjectStatus }) {
  const variant = VARIANT[status];
  return (
    <Badge variant={variant} className={cn(!variant && "bg-[#F4EBFF] text-[#6941C6]")}>
      {COST_PROJECT_STATUS_LABEL[status]}
    </Badge>
  );
}

/** Tanggal proyek disimpan tanpa jam (tengah malam UTC); tampilkan apa adanya tanpa geser zona waktu. */
export function formatProjectDate(value: string) {
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(value));
}

export function ProgressBar({ value }: { value: number }) {
  const percent = Math.min(100, Math.max(0, value));
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-neutral-border" aria-hidden="true">
        <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
      </div>
      <span className="text-xs text-ink-muted tabular-nums">{percent.toLocaleString("id-ID", { maximumFractionDigits: 2 })}%</span>
    </div>
  );
}
