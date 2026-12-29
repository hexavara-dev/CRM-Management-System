import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** Card section berjudul: kotak ikon biru muda, judul, subjudul, aksi opsional di kanan, lalu isi. */
export function SectionCard({
  icon: Icon,
  title,
  subtitle,
  action,
  children,
}: {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4 rounded-xl border border-neutral-border bg-white p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary-surface text-primary">
            <Icon className="size-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-primary-pressed">{title}</h2>
            <p className="text-sm text-primary">{subtitle}</p>
          </div>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
