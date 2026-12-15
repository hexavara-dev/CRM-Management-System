export function DetailStat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-ink-muted">{icon}</span>
      <div>
        <div className="text-ink-muted">{label}</div>
        <div className="font-semibold text-ink">{value}</div>
      </div>
    </div>
  );
}
