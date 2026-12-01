export function Stat({ icon, value, label }: { icon: React.ReactNode; value: number; label: string }) {
  return (
    <div className="flex items-center gap-2.5">
      {/* Kotak ikon berukuran tetap agar semua stat sejajar, ikon tidak mendominasi angka. */}
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#F4F4F5] text-[#6b6b6b] [&_svg]:size-4">
        {icon}
      </span>
      <div className="min-w-0 leading-tight">
        <div className="text-base font-semibold text-[#1f1f1f]">{value}</div>
        <div className="truncate text-xs text-[#6b6b6b]">{label}</div>
      </div>
    </div>
  );
}
