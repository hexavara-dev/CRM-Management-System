import { COST_PAYMENT_STATUS_LABEL, type CostTerminPaymentStatus } from "@/hooks/use-cost-in";
import { cn } from "@/lib/utils";

const STYLE: Record<CostTerminPaymentStatus, string> = {
  PAID: "bg-[#E7F6EC] text-[#12833B]",
  PARTIAL: "bg-[#FEF4E6] text-[#B54708]",
  UNPAID: "bg-[#F2F4F7] text-[#475467]",
};

/** Status pembayaran termin: Lunas / Sebagian / Belum dibayar. */
export function PaymentStatusBadge({ status }: { status: CostTerminPaymentStatus }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", STYLE[status])}>
      {COST_PAYMENT_STATUS_LABEL[status]}
    </span>
  );
}
