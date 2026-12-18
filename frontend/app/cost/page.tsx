"use client";

import { ArrowLeftRight, ArrowRight, CalendarDays, ReceiptText, Wallet, WalletCards, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { hasPermission } from "@/lib/permissions";
import { PageHeader } from "@/components/PageHeader";
import { AppSidebar } from "@/components/Sidebar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { type CostDashboard, useCostDashboard } from "@/hooks/use-cost-dashboard";
import type { CostProjectStatus } from "@/hooks/use-cost-projects";
import { errorMessage } from "@/hooks/use-projects";
import { formatRupiah } from "@/lib/helper";
import { cn } from "@/lib/utils";
import { StatusChart, TrendChart } from "./components/dashboard-charts";
import { MonthPicker } from "./components/month-picker";

const STATUS_LABEL: Record<CostProjectStatus, string> = {
  CANCELED: "Canceled",
  CLOSED: "Closed",
  HOLD: "Hold",
  ONGOING: "Ongoing",
  MAINTENANCE: "Maintenance",
  FINISH: "Complete",
};

function StatCard({ icon: Icon, label, loading, children, note }: { icon: LucideIcon; label: string; loading: boolean; children: ReactNode; note?: ReactNode }) {
  return (
    <div className="rounded-xl border border-neutral-border bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="font-medium text-primary-pressed">{label}</p>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-surface text-primary">
          <Icon className="size-5" />
        </span>
      </div>
      {loading ? <Skeleton className="mt-3 h-8 w-44" /> : <div className="mt-3 truncate text-2xl font-bold text-primary-pressed tabular-nums">{children}</div>}
      {note && !loading && <div className="mt-2 text-sm">{note}</div>}
    </div>
  );
}

function Panel({ title, subtitle, action, children, className }: { title: string; subtitle?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("flex flex-col rounded-xl border border-neutral-border bg-white p-5", className)}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-bold tracking-wide text-primary-pressed uppercase">{title}</h2>
          {subtitle && <p className="mt-1 text-sm text-ink-muted">{subtitle}</p>}
        </div>
        {action}
      </div>
      <div className="min-h-0 flex-1">{children}</div>
    </section>
  );
}

const DetailLink = ({ href }: { href: string }) => (
  <Link href={href} className="flex shrink-0 items-center gap-1 text-sm font-medium text-primary hover:underline">
    Detail <ArrowRight className="size-4" />
  </Link>
);

const Empty = ({ children }: { children: ReactNode }) => <p className="py-8 text-center text-sm text-ink-muted">{children}</p>;

function PanelBody({ loading, rows, empty, children }: { loading: boolean; rows: unknown[] | undefined; empty: string; children: ReactNode }) {
  if (loading) return <div className="space-y-3">{Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-8 w-full" />)}</div>;
  if (!rows?.length) return <Empty>{empty}</Empty>;
  return <>{children}</>;
}

function Content({ data, loading }: { data: CostDashboard | undefined; loading: boolean }) {
  const summary = data?.summary;
  const difference = Number(summary?.difference ?? 0);
  return (
    <>
      <div className={cn("grid gap-4 sm:grid-cols-2", summary?.financeBalance === null ? "xl:grid-cols-3" : "xl:grid-cols-4")}>
        <StatCard icon={WalletCards} label="Total Budget" loading={loading}>
          {formatRupiah(Number(summary?.budget ?? 0))}
        </StatCard>
        <StatCard
          icon={ReceiptText}
          label="Total Realization"
          loading={loading}
          note={<span className="text-primary">{formatRupiah(Number(summary?.request ?? 0))} (Request{summary?.requestCount ? ` · ${summary.requestCount}` : ""})</span>}
        >
          {formatRupiah(Number(summary?.realization ?? 0))}
        </StatCard>
        <StatCard icon={ArrowLeftRight} label="Difference" loading={loading} note={<span className="text-primary">{Number(summary?.differencePercent ?? 0).toLocaleString("id-ID", { maximumFractionDigits: 2 })} % dari budget</span>}>
          <span className={difference >= 0 ? "text-success" : "text-danger"}>
            {difference >= 0 ? "+ " : "− "}
            {formatRupiah(Math.abs(difference))}
          </span>
        </StatCard>
        {summary?.financeBalance !== null && (
          <StatCard icon={Wallet} label="Total Finance" loading={loading} note={<span className="text-ink-muted">Saldo seluruh rekening aktif</span>}>
            {formatRupiah(Number(summary?.financeBalance ?? 0))}
          </StatCard>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Realization Cost by Category" subtitle="Actual costs by category" action={<DetailLink href="/cost/projects" />}>
          <PanelBody loading={loading} rows={data?.categories} empty="Belum ada biaya yang disetujui pada periode ini.">
            <ul className="space-y-3">
              {data?.categories.map((row) => (
                <li key={row.id} className="group grid grid-cols-[minmax(0,7rem)_1fr_3rem_auto] items-center gap-3 text-sm" title={`${row.name}: ${formatRupiah(Number(row.amount))} (${row.percent}%)`}>
                  <span className="truncate text-ink-secondary">{row.name}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-primary-surface">
                    <span className="block h-full rounded-full bg-primary transition-[filter] group-hover:brightness-90" style={{ width: `${Math.max(Number(row.percent), 2)}%` }} />
                  </span>
                  <span className="text-ink-secondary tabular-nums">{Math.round(Number(row.percent))}%</span>
                  <span className="text-right font-semibold text-ink tabular-nums">{formatRupiah(Number(row.amount))}</span>
                </li>
              ))}
            </ul>
          </PanelBody>
        </Panel>

        <Panel title="Top Cost Project" subtitle="Project with the highest costs" action={<DetailLink href="/cost/projects" />}>
          <PanelBody loading={loading} rows={data?.topProjects} empty="Belum ada biaya yang disetujui pada periode ini.">
            <ul className="space-y-3">
              {data?.topProjects.map((row) => {
                const remaining = Number(row.remainingBudget);
                return (
                  <li key={row.id}>
                    <Link href={`/cost/projects/${row.id}/cost-out`} className="flex items-start justify-between gap-3 rounded-lg bg-neutral-surface px-4 py-3 transition-colors hover:bg-primary-surface">
                      <span className="min-w-0 truncate text-sm text-ink-secondary">{row.name}</span>
                      <span className="shrink-0 text-right">
                        <span className="block font-semibold text-ink tabular-nums">{formatRupiah(Number(row.amount))}</span>
                        <span className={cn("block text-xs tabular-nums", remaining < 0 ? "text-danger" : "text-success")} title={remaining < 0 ? "Melebihi budget proyek" : "Sisa budget proyek"}>
                          {remaining < 0 ? "−" : "+"}
                          {formatRupiah(Math.abs(remaining))}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </PanelBody>
        </Panel>

        <Panel title="Progres Project" subtitle="Project based on current status" action={<DetailLink href="/cost/projects" />}>
          <PanelBody loading={loading} rows={data?.progress} empty="Tidak ada proyek yang sedang berjalan.">
            <ul className="divide-y divide-neutral-border">
              {data?.progress.map((row) => (
                <li key={row.id}>
                  <Link href={`/cost/projects/${row.id}/progress`} className="flex items-center justify-between gap-3 py-3 text-sm hover:text-primary" title={`${row.completedItems} dari ${row.itemCount} pekerjaan selesai`}>
                    <span className="min-w-0 truncate text-ink-secondary">{row.name}</span>
                    <span className="flex shrink-0 items-center gap-2 tabular-nums">
                      <span className="font-semibold text-ink">
                        {row.completedItems}/{row.itemCount}
                      </span>
                      <span className="h-4 w-px bg-neutral-border" />
                      <span className="text-primary">{Math.round(Number(row.percent))}%</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </PanelBody>
        </Panel>
      </div>
    </>
  );
}

/** Dashboard Cost Management: ringkasan budget vs realisasi, biaya per kategori & proyek, progres, tren, dan status proyek. */
export default function CostManagementPage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  // Tanpa daftar permission (sesi lama/template), fallback ke role seperti hasPermission.
  const allowed = user?.permissions ? user.permissions.some((permission) => permission.startsWith("cost.")) : hasPermission(user, "cost.projects.view");
  const canView = hasPermission(user, "cost.projects.view");
  const [month, setMonth] = useState<string | null>(null);
  const [year, setYear] = useState(() => new Date().getFullYear());
  const dashboard = useCostDashboard(month, year);
  const years = Array.from({ length: 5 }, (_, index) => new Date().getFullYear() - index);

  // Tanpa permission Cost Management (mis. Sales), kembali ke halaman utama.
  useEffect(() => {
    if (!isLoading && user && !allowed) router.replace("/");
  }, [allowed, isLoading, router, user]);

  if (!allowed) return null;
  const data = dashboard.data;
  const loading = dashboard.isLoading;

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <PageHeader
          title="Dashboard"
          actions={
            canView && <MonthPicker value={month} onChange={setMonth} />
          }
        />
        <div className="space-y-4 p-4">
          {!canView ? (
            <Empty>Dashboard membutuhkan akses melihat proyek.</Empty>
          ) : dashboard.isError ? (
            <p className="rounded-xl border border-danger bg-danger-bg px-5 py-4 text-sm text-danger">
              {errorMessage(dashboard.error, "Gagal memuat dashboard.")}
              <button type="button" className="ml-1 cursor-pointer font-medium underline" onClick={() => dashboard.refetch()}>
                Coba lagi
              </button>
            </p>
          ) : (
            <>
              <Content data={data} loading={loading} />
              <div className="grid gap-4 xl:grid-cols-2">
                <Panel
                  title="Trend Cost Project"
                  subtitle="Actual cost over time."
                  action={
                    <Select value={String(year)} onValueChange={(value) => setYear(Number(value))}>
                      <SelectTrigger className="h-10 w-32 gap-2" aria-label="Tahun tren">
                        <CalendarDays className="size-4 text-ink-muted" />
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent align="end">
                        {years.map((option) => (
                          <SelectItem key={option} value={String(option)}>
                            {option}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  }
                >
                  {loading ? <Skeleton className="h-[280px] w-full" /> : <TrendChart trend={data?.trend ?? []} />}
                </Panel>
                <Panel
                  title="Ongoing Project"
                  action={
                    <p className="text-sm text-ink-muted">
                      <span className="font-bold text-ink">{data?.projectCount ?? 0}</span> Project
                    </p>
                  }
                >
                  {loading ? (
                    <Skeleton className="h-[280px] w-full" />
                  ) : (
                    <StatusChart rows={(data?.statusCounts ?? []).map((row) => ({ label: STATUS_LABEL[row.status], count: row.count }))} />
                  )}
                </Panel>
              </div>
            </>
          )}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
