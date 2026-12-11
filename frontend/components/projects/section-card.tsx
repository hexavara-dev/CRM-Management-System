export function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-neutral-border p-4">
      <h4 className="mb-3 text-sm font-semibold text-ink">{title}</h4>
      {children}
    </div>
  );
}
