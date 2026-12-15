export function Stat({ icon, value, label }: { icon: React.ReactNode; value: number; label: string }) {
  return (
    <div className="flex items-center gap-2.5">
      {/* Kotak ikon berukuran tetap agar semua stat sejajar, ikon tidak mendominasi angka. */}
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-neutral-focus text-ink-muted [&_svg]:size-4">
        {icon}
      </span>
      <div className="min-w-0 leading-tight">
        <div className="text-base font-semibold text-ink">{value}</div>
        <div className="truncate text-xs text-ink-muted">{label}</div>
      </div>
    </div>
  );
}
