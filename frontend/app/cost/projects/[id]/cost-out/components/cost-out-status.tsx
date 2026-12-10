import { COST_OUT_STATUS_LABEL, type CostOutStatus } from "@/hooks/use-cost-out";
import { cn } from "@/lib/utils";

const STYLE: Record<CostOutStatus, string> = {
  PENDING: "bg-[#F2F4F7] text-[#475467]",
  IN_REVIEW: "bg-[#E8F3FB] text-[#1980C0]",
  APPROVED: "bg-[#E7F6EC] text-[#12833B]",
  REJECTED: "bg-[#FDECEC] text-[#D64545]",
};

/** Status pengeluaran: Menunggu / Diproses / Disetujui / Ditolak. */
export function CostOutStatusBadge({ status }: { status: CostOutStatus }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", STYLE[status])}>
      {COST_OUT_STATUS_LABEL[status]}
    </span>
  );
}
