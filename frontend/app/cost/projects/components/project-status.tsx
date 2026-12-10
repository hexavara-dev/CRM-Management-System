import { COST_PROJECT_STATUS_LABEL, type CostProjectStatus } from "@/hooks/use-cost-projects";
import { cn } from "@/lib/utils";

const TONE: Record<CostProjectStatus, string> = {
  ONGOING: "bg-[#E8F3FB] text-[#1980C0]",
  FINISH: "bg-[#E7F6EC] text-[#12833B]",
  CLOSED: "bg-[#F2F4F7] text-[#475467]",
  MAINTENANCE: "bg-[#F4EBFF] text-[#6941C6]",
  CANCELED: "bg-[#FDECEC] text-[#B42318]",
  HOLD: "bg-[#FEF4E6] text-[#B54708]",
};

export function ProjectStatusBadge({ status }: { status: CostProjectStatus }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap", TONE[status])}>
      {COST_PROJECT_STATUS_LABEL[status]}
    </span>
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
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#E4E4E7]" aria-hidden="true">
        <div className="h-full rounded-full bg-[#1980C0]" style={{ width: `${percent}%` }} />
      </div>
      <span className="text-xs text-[#6b6b6b] tabular-nums">{percent.toLocaleString("id-ID", { maximumFractionDigits: 2 })}%</span>
    </div>
  );
}
