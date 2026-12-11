import Link from "next/link";
import { COST_PROJECT_STATUS_LABEL, type CostProjectListItem } from "@/hooks/use-cost-projects";
import { formatRupiah } from "@/lib/helper";

/** Gambar default proyek CBS (header overview dan card gallery). */
export const DEFAULT_PROJECT_IMAGE = "/images/cost/project-default.jpg";

/** Lama proyek dalam bulan (dibulatkan ke atas, minimal 1). */
export function projectDuration(startDate: string, endDate: string) {
  const days = (new Date(endDate).getTime() - new Date(startDate).getTime()) / 86_400_000;
  return `${Math.max(1, Math.ceil((days + 1) / 30))} Bulan`;
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 px-3 first:pl-0 last:pr-0">
      <p className="text-xs text-ink-muted">{label}</p>
      <p className="mt-0.5 truncate text-sm font-semibold text-ink" title={value}>
        {value}
      </p>
    </div>
  );
}

/** Kartu proyek pada tampilan Gallery; seluruh kartu membuka detail proyek. */
export function ProjectCard({ project }: { project: CostProjectListItem }) {
  const progress = Math.min(100, Math.max(0, Number(project.progress)));
  return (
    <Link
      href={`/cost/projects/${project.id}`}
      className="group flex flex-col overflow-hidden rounded-xl border border-neutral-border bg-white transition hover:border-primary/40 hover:shadow-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <div className="relative h-36 shrink-0">
        {/* Tanpa foto, pakai gambar default yang sama dengan header overview. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={project.imageUrl ?? DEFAULT_PROJECT_IMAGE} alt={project.name} className="size-full object-cover" />
        <span className="absolute top-3 right-3 rounded-full bg-white px-3 py-1 text-xs font-medium text-primary shadow-sm">
          {COST_PROJECT_STATUS_LABEL[project.status]}
        </span>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <p className="truncate text-base font-semibold text-ink group-hover:text-primary" title={project.name}>
          {project.name}
        </p>
        <p className="mt-0.5 truncate text-sm text-ink-muted" title={project.description ?? undefined}>
          {project.description || "Belum ada deskripsi."}
        </p>
        <div className="mt-3 grid grid-cols-[auto_auto_minmax(0,1fr)] divide-x divide-neutral-border">
          <Fact label="Duration" value={projectDuration(project.startDate, project.endDate)} />
          <Fact label="Budget" value={formatRupiah(Number(project.budget))} />
          <Fact label="Location" value={project.location || "-"} />
        </div>
        <div className="mt-auto pt-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-ink-muted">Progress</span>
            <span className="font-semibold text-primary tabular-nums">
              {progress.toLocaleString("id-ID", { maximumFractionDigits: 2 })}%
            </span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-neutral-focus" aria-hidden="true">
            <div className="h-full rounded-full bg-primary" style={{ width: `${progress}%` }} />
          </div>
        </div>
      </div>
    </Link>
  );
}
