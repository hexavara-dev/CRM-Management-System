import { cn } from "@/lib/utils";

export const formatPercent = (value: string | number | null) => (value === null ? "-" : `${Number(value).toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`);

/** Pemakaian RAB: hijau ≤ 80%, kuning ≤ 100%, merah bila melebihi. */
export function UsageBar({ usage, overBudget, marker }: { usage: string | null; overBudget: boolean; marker?: number }) {
  if (usage === null) return <span className={cn("text-sm", overBudget ? "font-medium text-[#D64545]" : "text-[#98A2B3]")}>{overBudget ? "Tanpa RAB" : "-"}</span>;
  const value = Number(usage);
  const color = overBudget ? "bg-[#D64545]" : value > 80 ? "bg-[#F79009]" : "bg-[#12B76A]";
  return (
    <div className="flex items-center gap-2">
      <div className="relative h-2 min-w-20 flex-1 overflow-hidden rounded-full bg-[#EEF2F6]">
        <div className={cn("h-full rounded-full", color)} style={{ width: `${Math.min(value, 100)}%` }} />
        {marker !== undefined && <div className="absolute inset-y-0 w-0.5 bg-[#1f1f1f]" style={{ left: `${Math.min(marker, 100)}%` }} title={`Progres fisik ${formatPercent(marker)}`} />}
      </div>
      <span className={cn("w-16 text-right text-xs tabular-nums", overBudget ? "font-semibold text-[#D64545]" : "text-[#475467]")}>{formatPercent(usage)}</span>
    </div>
  );
}
