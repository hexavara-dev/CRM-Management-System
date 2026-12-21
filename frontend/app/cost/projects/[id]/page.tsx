"use client";

import {
  CalendarDays,
  ChartColumn,
  ChartSpline,
  Clock,
  Ellipsis,
  FilePlus2,
  Files,
  LayoutGrid,
  MapPin,
  Pencil,
  ReceiptText,
  Trash2,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { useAuth } from "@/components/auth/auth-provider";
import { PageHeader } from "@/components/PageHeader";
import { getBreadcrumbTrail } from "@/components/PageHeading";
import { AppSidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { COST_CATEGORY_TYPE_LABEL, useCostMasterList } from "@/hooks/use-cost-master";
import { COST_PROJECT_STATUS_LABEL, useCostProject, useCostProjectMutations } from "@/hooks/use-cost-projects";
import { useCostReport } from "@/hooks/use-cost-report";
import { type CostTerminRow, useCostTermins } from "@/hooks/use-cost-termins";
import { errorMessage } from "@/hooks/use-projects";
import { formatRupiah } from "@/lib/helper";
import { hasPermission } from "@/lib/permissions";
import { projectDuration } from "../components/project-card";
import { DEFAULT_PROJECT_IMAGE } from "../components/project-card";
import { ProjectWizard } from "../components/project-wizard";
import { formatProjectDate } from "../components/project-status";
import { SelectionDialog } from "../components/selection-dialog";

/** Gambar header default bila user belum mengunggah foto project. */

function Section({
  icon: Icon,
  title,
  subtitle,
  action,
  children,
}: {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  action?: React.ReactNode;
  children: React.ReactNode;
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

function StatCard({ icon: Icon, label, value, loading }: { icon: LucideIcon; label: string; value: string; loading?: boolean }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-neutral-border bg-white p-4">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-surface text-primary">
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm text-primary">{label}</p>
        {loading ? (
          <Skeleton className="mt-1 h-6 w-28" />
        ) : (
          <p className="truncate text-base font-bold text-ink" title={value}>
            {value}
          </p>
        )}
      </div>
    </div>
  );
}

function InfoTile({ title, description, value }: { title: string; description: string; value?: string }) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg border border-neutral-border bg-neutral-surface px-4 py-3">
      <div className="min-w-0">
        <p className="truncate font-semibold text-ink" title={title}>
          {title}
        </p>
        <p className="truncate text-sm text-ink-muted" title={description}>
          {description}
        </p>
      </div>
      {value && <p className="shrink-0 font-semibold text-primary tabular-nums">{value}</p>}
    </div>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="rounded-lg border border-dashed border-neutral-border py-8 text-center text-sm text-ink-muted">{children}</p>
);

export default function CostProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const trail = getBreadcrumbTrail(usePathname());
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const canView = hasPermission(user, "cost.projects.view");
  const canManage = hasPermission(user, "cost.projects.manage");
  const canPlan = hasPermission(user, "cost.planning.view");
  const canReport = hasPermission(user, "cost.report.view");
  const project = useCostProject(id);
  const termins = useCostTermins(id);
  const report = useCostReport(id);
  const { remove, setCategories } = useCostProjectMutations();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [picking, setPicking] = useState<"categories" | null>(null);
  const categoryOptions = useCostMasterList("categories", { page: 1, limit: 100, isActive: true });

  useEffect(() => {
    if (!isLoading && user && !canView) router.replace("/cost");
  }, [canView, isLoading, router, user]);

  if (!canView) return null;
  const data = project.data;
  const notFound = isAxiosError(project.error) && project.error.response?.status === 404;
  const progress = Math.min(100, Math.max(0, Number(data?.progress ?? 0)));
  // Angka dari Cost Report hanya untuk user yang boleh melihat laporan.
  const money = (value: string | undefined) => (canReport && value !== undefined ? formatRupiah(Number(value)) : "-");
  const terminRows = (termins.data?.termins ?? []).filter((row) => row.category === "TERMIN");
  const adendumRows = (termins.data?.termins ?? []).filter((row) => row.category === "ADENDUM");
  const contractValue = Number(termins.data?.summary.contractValue ?? 0);
  const terminPercent = (termin: CostTerminRow) => {
    const percent =
      termin.progressPercent !== null
        ? Number(termin.progressPercent)
        : contractValue > 0
          ? (Number(termin.nominal) / contractValue) * 100
          : 0;
    return `${percent.toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`;
  };

  // Kategori nonaktif yang sudah dipilih tetap ditampilkan agar bisa dipertahankan atau dilepas.
  const categoryChoices = [
    ...(categoryOptions.data?.data ?? []).map((category) => ({ id: category.id, label: category.name, hint: COST_CATEGORY_TYPE_LABEL[category.costType] })),
    ...(data?.categories ?? [])
      .filter(({ category }) => !category.isActive)
      .map(({ category }) => ({ id: category.id, label: category.name, hint: `${COST_CATEGORY_TYPE_LABEL[category.costType]} · Nonaktif` })),
  ];

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <PageHeader title={data?.name ?? "Detail Proyek"} breadcrumbs={[...trail, data?.name ?? "Detail"]} />
        <div className="space-y-4 p-4">

          {project.isLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-48 rounded-xl" />
              <Skeleton className="h-32 rounded-xl" />
            </div>
          ) : project.isError || !data ? (
            <div className="rounded-xl border border-dashed border-neutral-border bg-white py-16 text-center text-sm text-ink-muted">
              {notFound ? "Proyek tidak ditemukan atau Anda tidak ditugaskan ke proyek ini." : errorMessage(project.error, "Gagal memuat proyek.")}
              {!notFound && (
                <button type="button" className="ml-1 cursor-pointer font-medium text-danger underline" onClick={() => project.refetch()}>
                  Coba lagi
                </button>
              )}
            </div>
          ) : (
            <>
              <section
                className="relative overflow-hidden rounded-xl bg-primary bg-cover bg-center p-5 text-white sm:p-6"
                // Foto project belum ada; pakai gambar default. Bila file tidak ada, tampil gradasi biru saja.
                style={{ backgroundImage: `linear-gradient(90deg, var(--primary) 0%, var(--primary) 25%, color-mix(in srgb, var(--primary) 15%, transparent) 60%, transparent 100%), url(${data.imageUrl ?? DEFAULT_PROJECT_IMAGE})` }}
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <p className="text-sm text-white/85">Project Overview</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="text-h4 leading-tight font-bold break-words">{data.name}</h1>
                      <span className="rounded-full bg-white/25 px-2.5 py-0.5 text-xs font-medium">{COST_PROJECT_STATUS_LABEL[data.status]}</span>
                    </div>
                    {data.description && <p className="text-sm text-white/90">{data.description}</p>}
                    <div className="flex flex-wrap gap-x-6 gap-y-1.5 pt-2 text-sm">
                      <span className="flex items-center gap-1.5">
                        <Clock className="size-4" />
                        {formatProjectDate(data.startDate)} – {formatProjectDate(data.endDate)} ({projectDuration(data.startDate, data.endDate)})
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Wallet className="size-4" />
                        {formatRupiah(Number(data.budget))}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <MapPin className="size-4" />
                        {data.location || "-"}
                      </span>
                    </div>
                  </div>
                  {canManage && (
                    <div className="flex shrink-0 gap-2">
                      <Button type="button" variant="outline" className="border-white bg-white text-primary hover:bg-white/90 hover:text-primary" onClick={() => setEditing(true)}>
                        <Pencil className="size-4" />
                        Edit Project
                      </Button>
                      <Button type="button" variant="outline" className="border-danger bg-white text-danger hover:bg-white/90 hover:text-danger" onClick={() => setDeleting(true)}>
                        <Trash2 className="size-4" />
                        Delete
                      </Button>
                    </div>
                  )}
                </div>
              </section>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <StatCard icon={Wallet} label="Total Budget" value={formatRupiah(Number(data.budget))} />
                <StatCard icon={ReceiptText} label="Total Realisasi Cost" value={money(report.data?.summary.actual)} loading={report.isLoading} />
                <StatCard icon={ChartSpline} label={`Total ${data.budgetType}`} value={money(report.data?.summary.rab)} loading={report.isLoading} />
                <StatCard icon={ChartColumn} label="Total Expense" value={money(report.data?.summary.pending)} loading={report.isLoading} />
                <div className="flex items-center gap-3 rounded-xl border border-neutral-border bg-white p-4">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-surface text-primary">
                    <Ellipsis className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-primary">Progress</p>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-focus" aria-hidden="true">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${progress}%` }} />
                      </div>
                      <span className="text-sm font-semibold text-primary-pressed tabular-nums">{progress.toLocaleString("id-ID", { maximumFractionDigits: 2 })}%</span>
                    </div>
                  </div>
                </div>
              </div>

              <Section icon={CalendarDays} title="Termin Information" subtitle="Project Milestone Schedule Information">
                {!canPlan ? (
                  <Empty>Anda tidak memiliki akses melihat termin.</Empty>
                ) : termins.isLoading ? (
                  <Skeleton className="h-24 rounded-xl" />
                ) : terminRows.length === 0 ? (
                  <Empty>Belum ada termin pada proyek ini.</Empty>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2">
                    {terminRows.map((termin) => (
                      <InfoTile
                        key={termin.id}
                        title={`${termin.label} (${terminPercent(termin)})`}
                        description={termin.description || "-"}
                        value={formatRupiah(Number(termin.nominal))}
                      />
                    ))}
                  </div>
                )}
              </Section>

              <Section
                icon={LayoutGrid}
                title="Cost Breakdown Structure (CBS)"
                subtitle="The CBS category used for this project's WBS"
                action={
                  canManage && (
                    <Button type="button" variant="outline" size="sm" onClick={() => setPicking("categories")}>
                      Atur Kategori
                    </Button>
                  )
                }
              >
                {data.categories.length === 0 ? (
                  <Empty>Belum ada kategori CBS. {canManage ? `Pilih kategori yang akan dipakai untuk ${data.budgetType} proyek ini.` : ""}</Empty>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {data.categories.map(({ id: rowId, category }) => (
                      <InfoTile
                        key={rowId}
                        title={category.name}
                        description={`${COST_CATEGORY_TYPE_LABEL[category.costType]}${category.isActive ? "" : " · Nonaktif"}`}
                      />
                    ))}
                  </div>
                )}
              </Section>

              <Section icon={Files} title="Adendum Information" subtitle="Information Regarding Project Addendum Schedule">
                {!canPlan ? (
                  <Empty>Anda tidak memiliki akses melihat adendum.</Empty>
                ) : termins.isLoading ? (
                  <Skeleton className="h-24 rounded-xl" />
                ) : adendumRows.length === 0 ? (
                  <Link
                    href={`/cost/projects/${data.id}/termin`}
                    className="flex flex-col items-center rounded-lg border border-dashed border-neutral-border py-10 text-center transition-colors hover:bg-neutral-surface"
                  >
                    <FilePlus2 className="size-12 text-ink-subtle" strokeWidth={1.25} />
                    <p className="mt-3 font-medium text-primary-pressed">Belum ada adendum pada proyek ini</p>
                    <p className="mt-1 text-sm text-primary">Klik untuk menambah adendum</p>
                  </Link>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2">
                    {adendumRows.map((adendum) => (
                      <InfoTile
                        key={adendum.id}
                        title={adendum.label}
                        description={adendum.description || "-"}
                        value={formatRupiah(Number(adendum.nominal))}
                      />
                    ))}
                  </div>
                )}
              </Section>
            </>
          )}
        </div>

        {editing && data && <ProjectWizard project={data} onClose={() => setEditing(false)} />}
        {picking === "categories" && data && (
          <SelectionDialog
            title="Atur Kategori CBS"
            description="Pilih kategori CBS aktif yang dipakai proyek ini."
            options={categoryChoices}
            initial={data.categories.map((row) => row.category.id)}
            loading={categoryOptions.isLoading}
            error={categoryOptions.isError ? errorMessage(categoryOptions.error, "Gagal memuat kategori CBS.") : undefined}
            emptyText="Belum ada kategori CBS aktif. Tambahkan lewat menu Master Data."
            saving={setCategories.isPending}
            onSave={async (categoryIds) => {
              await setCategories.mutateAsync({ id: data.id, categoryIds });
            }}
            onClose={() => setPicking(null)}
          />
        )}
        <ConfirmModal
          isOpen={deleting}
          onClose={() => setDeleting(false)}
          onConfirm={async () => {
            if (!data) return;
            try {
              await remove.mutateAsync(data.id);
              router.replace("/cost/projects");
            } catch {
              // Pesan error ditampilkan oleh mutation.
            }
          }}
          variant="split"
          title="Delete Project?"
          description="You are about to permanently delete the project data. This action cannot be undone, and all information associated with this project data will be lost."
          confirmLabel="Delete"
          loading={remove.isPending}
        />
      </SidebarInset>
    </SidebarProvider>
  );
}
