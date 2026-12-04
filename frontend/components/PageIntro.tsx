import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** Judul di dalam konten halaman: kotak ikon, judul, deskripsi, dan tombol di kanan. */
export function PageIntro({
  icon: Icon,
  media,
  title,
  description,
  actions,
}: {
  icon: LucideIcon;
  /** Pengganti kotak ikon, mis. logo. */
  media?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex items-center gap-4">
        {media ?? (
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#E5F1FA] text-[#1980C0] sm:size-14">
            <Icon className="size-6 sm:size-7" />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="type-h3 text-[#1f1f1f]">{title}</h1>
          {description && <p className="text-sm text-[#475467]">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
