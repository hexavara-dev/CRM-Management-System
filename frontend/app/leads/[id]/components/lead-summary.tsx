import { SummaryStrip } from "@/components/detail/summary-strip";
import type { Lead } from "@/types/lead";
import { CalendarClock, Megaphone, Target, UserRound } from "lucide-react";

export function activityAge(value: string) {
  const days = Math.max(0, Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(value).setHours(0, 0, 0, 0)) / 86_400_000));
  return days === 0 ? "Hari ini" : `${days} hari lalu`;
}

export const shortDate = (value: string) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value));

export function LeadSummary({ lead }: { lead: Lead }) {
  const lastActivity = [...(lead.activities ?? [])].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))[0];
  return (
    <SummaryStrip
      items={[
        { label: "Fase Leads", value: lead.stage?.name || "Belum ditentukan", icon: Target },
        { label: "Sumber Lead", value: lead.source?.name || "Belum ditentukan", icon: Megaphone },
        { label: "Assigned Sales", value: lead.assignedUser?.name || "Belum ditugaskan", icon: UserRound },
        {
          label: "Last Activity",
          value: lastActivity ? `${shortDate(lastActivity.createdAt)} (${activityAge(lastActivity.createdAt)})` : "Belum ada aktivitas",
          icon: CalendarClock,
        },
      ]}
    />
  );
}
