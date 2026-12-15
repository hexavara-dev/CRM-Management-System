export function InfoCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-neutral-border bg-white">
      <h3 className="border-b border-[#EDEDED] px-3 py-2 text-xs font-semibold text-ink">{title}</h3>
      <div className="p-3">{children}</div>
    </div>
  );
}
