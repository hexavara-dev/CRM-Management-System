import type { LucideIcon } from "lucide-react";

export type SummaryItem = { label: string; value: string; icon: LucideIcon; title?: string };

/** Strip ringkasan 4 kotak di bawah header halaman detail (Lead/Deal). */
export function SummaryStrip({ items }: { items: SummaryItem[] }) {
  return (
    <section className="grid overflow-hidden rounded-xl bg-[#F5F7FC] sm:grid-cols-2 lg:grid-cols-4">
      {items.map(({ label, value, icon: Icon, title }, index) => (
        <div key={label} className={`flex items-center gap-3 px-4 py-3 ${index > 0 ? "lg:border-l" : ""}`}>
          <Icon className="size-5 shrink-0 text-[#344054]" />
          <div className="min-w-0">
            <p className="text-xs text-[#667085]">{label}</p>
            <p className="truncate text-sm font-semibold text-[#101828]" title={title ?? value}>{value}</p>
          </div>
        </div>
      ))}
    </section>
  );
}
