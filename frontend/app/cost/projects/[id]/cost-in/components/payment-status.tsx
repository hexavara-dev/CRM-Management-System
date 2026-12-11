import { COST_PAYMENT_STATUS_LABEL, type CostTerminPaymentStatus } from "@/hooks/use-cost-in";
import { Badge } from "@/components/ui/badge";

const VARIANT: Record<CostTerminPaymentStatus, "success" | "warning" | "neutral" | "info" | "danger"> = {
  PAID: "success",
  PARTIAL: "warning",
  UNPAID: "neutral",
};

/** Status pembayaran termin: Lunas / Sebagian / Belum dibayar. */
export function PaymentStatusBadge({ status }: { status: CostTerminPaymentStatus }) {
  return (
    <Badge variant={VARIANT[status]}>
      {COST_PAYMENT_STATUS_LABEL[status]}
    </Badge>
  );
}
