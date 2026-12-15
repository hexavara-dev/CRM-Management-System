import { COST_OUT_STATUS_LABEL, type CostOutStatus } from "@/hooks/use-cost-out";
import { Badge } from "@/components/ui/badge";

const VARIANT: Record<CostOutStatus, "success" | "warning" | "neutral" | "info" | "danger"> = {
  PENDING: "neutral",
  IN_REVIEW: "info",
  APPROVED: "success",
  REJECTED: "danger",
};

/** Status pengeluaran: Menunggu / Diproses / Disetujui / Ditolak. */
export function CostOutStatusBadge({ status }: { status: CostOutStatus }) {
  return (
    <Badge variant={VARIANT[status]}>
      {COST_OUT_STATUS_LABEL[status]}
    </Badge>
  );
}
