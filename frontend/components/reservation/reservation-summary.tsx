import { CalendarCheck2, CalendarDays, CircleX, Clock3 } from "lucide-react";
import { KpiCard } from "@/components/ui/kpi-card";
import type { ReservationSummaryData } from "./reservation-types";

/** Ringkasan reservasi dengan kartu KPI yang sama seperti Leads dan Deals. */
export function ReservationSummary({ summary }: { summary: ReservationSummaryData }) {
  return (
    <section aria-label="Ringkasan reservasi" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard
        title="Total Reservasi"
        value={summary.total}
        Icon={CalendarDays}
        className="border-blue-100 bg-blue-50/80"
        iconClassName="bg-blue-100 text-blue-600"
      />
      <KpiCard
        title="Aktif (Berlaku)"
        value={summary.active}
        Icon={CalendarCheck2}
        className="border-green-100 bg-green-50/80"
        iconClassName="bg-green-100 text-green-600"
      />
      <KpiCard
        title="Menunggu Pembayaran"
        value={summary.paymentPending}
        Icon={Clock3}
        className="border-amber-100 bg-amber-50/80"
        iconClassName="bg-amber-100 text-amber-600"
      />
      <KpiCard
        title="Kedaluwarsa"
        value={summary.expired}
        Icon={CircleX}
        className="border-rose-100 bg-rose-50/80"
        iconClassName="bg-rose-100 text-rose-600"
      />
    </section>
  );
}
