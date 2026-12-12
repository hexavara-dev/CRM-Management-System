import { activityAge, shortDate } from "@/app/leads/[id]/components/lead-summary";
import { SummaryStrip } from "@/components/detail/summary-strip";
import { formatRupiah, formatRupiahCompact } from "@/lib/helper";
import type { Deal } from "@/types/deal";
import { CalendarClock, Target, Tag, UserRound } from "lucide-react";

/** Ringkasan Deal di bawah header, sama bentuknya dengan ringkasan detail Lead. */
export function DealSummary({ deal, stageName }: { deal: Deal; stageName?: string }) {
  const amount = Number(deal.amount ?? deal.expectedAmount ?? 0);
  const lastActivity =
    deal.lastActivityAt ||
    deal.activities?.reduce<string | undefined>(
      (latest, activity) => (!latest || new Date(activity.createdAt) > new Date(latest) ? activity.createdAt : latest),
      undefined,
    );
  return (
    <SummaryStrip
      items={[
        { label: "Fase Deal", value: stageName || deal.stage?.name || "Belum ditentukan", icon: Target },
        { label: "Nilai Deal", value: amount ? formatRupiahCompact(amount) : "Belum diisi", title: amount ? formatRupiah(amount) : undefined, icon: Tag },
        { label: "Assigned Sales", value: deal.assignedUser?.name || "Belum ditugaskan", icon: UserRound },
        { label: "Last Activity", value: lastActivity ? `${shortDate(lastActivity)} (${activityAge(lastActivity)})` : "Belum ada aktivitas", icon: CalendarClock },
      ]}
    />
  );
}
