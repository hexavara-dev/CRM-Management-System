"use client";

import { isAxiosError } from "axios";
import { CalendarArrowUp, CalendarRange, ChartLine, Flag, Hourglass, type LucideIcon, Save, Search, SquarePen } from "lucide-react";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { PageHeader } from "@/components/PageHeader";
import { getBreadcrumbTrail } from "@/components/PageHeading";
import { AppSidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Input } from "@/components/ui/input";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { useCostBudgetLabel } from "@/hooks/use-cost-projects";
import { type CostScheduleItem, type CostScheduleOverview, type CostScheduleWeek, useCostSchedule, useSaveCostSchedule } from "@/hooks/use-cost-schedule";
import { errorMessage } from "@/hooks/use-projects";
import { hasPermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import {
  buildColumns,
  EMPTY_PLAN,
  fillPlan,
  formatDate,
  formatDuration,
  formatPercent,
  type Period,
  type Plan,
  type Plans,
  parentPlans,
  plansOf,
  samePlan,
  togglePlan,
  type View,
} from "./components/schedule-plan";
import { ScheduleTable } from "./components/schedule-table";

const STATUS: Record<CostScheduleOverview["summary"]["status"], { label: string; className: string }> = {
  ON_TRACK: { label: "On Track", className: "bg-success-bg text-success" },
  LATE: { label: "Terlambat", className: "bg-danger-bg text-danger" },
  FINISHED: { label: "Selesai", className: "bg-primary-surface text-primary" },
};
const NO_ITEMS: CostScheduleItem[] = [];
const NO_WEEKS: CostScheduleWeek[] = [];
const NO_COLLAPSE = new Set<string>();
/** Tanggal hari ini (YYYY-MM-DD) menurut jam pengguna. */
const todayOf = () => new Date().toLocaleDateString("en-CA");

function SummaryCard({ icon: Icon, label, value, badge }: { icon: LucideIcon; label: string; value: string; badge?: { label: string; className: string } }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-neutral-border bg-white p-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-surface text-primary">
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-sm text-ink-secondary">{label}</p>
        <p className="flex items-center gap-2 text-base font-bold text-ink tabular-nums">
          <span className="truncate">{value}</span>
          {badge && <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold", badge.className)}>{badge.label}</span>}
        </p>
      </div>
    </div>
  );
}

type SegmentedProps<T extends string> = {
  label: string;
  value: T;
  options: { value: T; label: string; disabled?: boolean; title?: string }[];
  onChange?: (value: T) => void;
};

function Segmented<T extends string>({ label, value, options, onChange }: SegmentedProps<T>) {
  return (
    <fieldset aria-label={label} className="flex h-10 shrink-0 rounded-lg border border-neutral-border bg-white p-0.5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          disabled={option.disabled}
          title={option.title}
          onClick={() => onChange?.(option.value)}
          className={cn(
            "cursor-pointer rounded-md px-3 text-sm font-medium whitespace-nowrap text-ink-secondary disabled:cursor-not-allowed disabled:text-ink-subtle",
            option.value === value && "bg-primary-surface text-primary",
          )}
        >
          {option.label}
        </button>
      ))}
    </fieldset>
  );
}

/** Schedule Timeline proyek: jadwal pekerjaan WBS per minggu atau bulan. */
export default function CostSchedulePage() {
  const { id } = useParams<{ id: string }>();
  const budgetLabel = useCostBudgetLabel(id);
  const trail = getBreadcrumbTrail(usePathname());
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const canView = hasPermission(user, "cost.planning.view");
  const canManage = hasPermission(user, "cost.planning.manage");
  const schedule = useCostSchedule(id);
  const save = useSaveCostSchedule(id);
  const [period, setPeriod] = useState<Period>("month");
  const [view, setView] = useState<View>("gantt");
  const [search, setSearch] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  /** Salinan jadwal saat mode edit; `base` pembanding untuk mengetahui pekerjaan yang berubah. */
  const [draft, setDraft] = useState<{ base: Plans; plans: Plans } | null>(null);
  /** Menunggu konfirmasi buang perubahan: tautan tujuan, atau "" untuk sekadar batal edit. */
  const [leaving, setLeaving] = useState<string | null>(null);

  const data = schedule.data;
  const items = data?.items ?? NO_ITEMS;
  const weeks = data?.weeks ?? NO_WEEKS;
  const saved = useMemo(() => plansOf(items), [items]);
  const plans = draft?.plans ?? saved;
  const parents = useMemo(() => parentPlans(items, plans), [items, plans]);
  const columns = useMemo(() => buildColumns(weeks, period), [weeks, period]);
  const changed = useMemo(
    () => (draft ? Object.keys(draft.plans).filter((itemId) => !samePlan(draft.plans[itemId], draft.base[itemId] ?? EMPTY_PLAN)) : []),
    [draft],
  );
  const dirty = changed.length > 0;

  const query = search.trim().toLowerCase();
  const visibleItems = useMemo(() => {
    const byId = new Map(items.map((item) => [item.id, item]));
    const ancestors = (item: CostScheduleItem) => {
      const list: string[] = [];
      for (let parent = item.parentId; parent; parent = byId.get(parent)?.parentId ?? null) list.push(parent);
      return list;
    };
    if (!query) return items.filter((item) => !ancestors(item).some((parent) => collapsed.has(parent)));
    // Yang cocok tampil bersama induk dan sub-pekerjaannya, tanpa memperhatikan lipatan.
    const matched = new Set(items.filter((item) => `${item.code} ${item.description}`.toLowerCase().includes(query)).map((item) => item.id));
    const keep = new Set(matched);
    for (const item of items) {
      const line = ancestors(item);
      if (matched.has(item.id)) for (const parent of line) keep.add(parent);
      else if (line.some((parent) => matched.has(parent))) keep.add(item.id);
    }
    return items.filter((item) => keep.has(item.id));
  }, [collapsed, items, query]);

  const toggleCollapse = useCallback((itemId: string) => {
    setCollapsed((current) => {
      const next = new Set(current);
      if (!next.delete(itemId)) next.add(itemId);
      return next;
    });
  }, []);
  const saving = save.isPending;
  const changePlan = useCallback(
    (itemId: string, change: (plan: Plan) => Plan) => {
      if (saving) return;
      setDraft((current) => current && { ...current, plans: { ...current.plans, [itemId]: change(current.plans[itemId] ?? EMPTY_PLAN) } });
    },
    [saving],
  );
  const toggleWeeks = useCallback((itemId: string, columnWeeks: string[]) => changePlan(itemId, (plan) => togglePlan(plan, columnWeeks)), [changePlan]);
  const fillWeeks = useCallback(
    (itemId: string, columnWeeks: string[], percent: number) => changePlan(itemId, (plan) => fillPlan(plan, columnWeeks, percent)),
    [changePlan],
  );

  useEffect(() => {
    if (!isLoading && user && !canView) router.replace(`/cost/projects/${id}`);
  }, [canView, id, isLoading, router, user]);

  // Perubahan belum disimpan: tahan tutup/muat ulang tab dan klik tautan di dalam aplikasi.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    const hold = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || link.target === "_blank" || link.origin !== window.location.origin || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      event.stopPropagation();
      setLeaving(link.pathname + link.search);
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", hold, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", hold, true);
    };
  }, [dirty]);

  if (!canView) return null;
  const notFound = isAxiosError(schedule.error) && schedule.error.response?.status === 404;
  const emptySchedule = Object.values(plans).every((plan) => Object.keys(plan).length === 0);

  const submit = async () => {
    if (!draft) return;
    try {
      if (dirty) {
        await save.mutateAsync(
          changed.map((wbsItemId) => ({ wbsItemId, weeks: Object.entries(draft.plans[wbsItemId]).map(([weekStart, percent]) => ({ weekStart, percent })) })),
        );
      }
      setDraft(null);
    } catch {
      // Pesan error ditampilkan oleh mutation; draf tetap terbuka.
    }
  };

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <PageHeader title="Schedule Timeline" breadcrumbs={[...trail, data?.project.name ?? "Detail", "Schedule Timeline"]} />
        <div className="space-y-4 p-4">
          <div className="flex items-start gap-3">
            <CalendarRange className="mt-1 size-8 shrink-0 text-primary" />
            <div>
              <h1 className="text-xl font-bold text-ink">Schedule Timeline</h1>
              <p className="text-sm text-ink-secondary">Rencana pelaksanaan setiap work item per minggu dan bulan</p>
            </div>
          </div>

          {schedule.isLoading ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map((item) => (
                  <Skeleton key={item} className="h-20 rounded-xl" />
                ))}
              </div>
              <Skeleton className="h-96 rounded-xl" />
            </div>
          ) : schedule.isError || !data ? (
            <div className="rounded-xl border border-dashed border-neutral-border bg-white py-16 text-center text-sm text-ink-muted">
              {notFound ? "Proyek tidak ditemukan atau Anda tidak ditugaskan ke proyek ini." : errorMessage(schedule.error, "Gagal memuat jadwal.")}
              {!notFound && (
                <button type="button" className="ml-1 cursor-pointer font-medium text-danger underline" onClick={() => schedule.refetch()}>
                  Coba lagi
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <SummaryCard icon={CalendarArrowUp} label="Start Plan" value={formatDate(data.project.startDate)} />
                <SummaryCard icon={Flag} label="Finish Plan" value={formatDate(data.project.endDate)} />
                <SummaryCard icon={Hourglass} label="Duration Plan" value={formatDuration(data.project.startDate, data.project.endDate)} />
                <SummaryCard icon={ChartLine} label="Actual Progress" value={formatPercent(data.summary.progress)} badge={STATUS[data.summary.status]} />
              </div>

              {items.length === 0 ? (
                <div className="rounded-xl border border-dashed border-neutral-border bg-white py-16 text-center text-sm text-ink-muted">
                  Belum ada pekerjaan.{" "}
                  <Link href={`/cost/projects/${id}/wbs`} className="font-medium text-primary hover:underline">
                    Susun WBS & {budgetLabel}
                  </Link>{" "}
                  terlebih dahulu.
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="relative w-full sm:w-72">
                      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-subtle" />
                      <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search" aria-label="Cari pekerjaan" className="h-10 bg-white pl-9" />
                    </div>
                    <Segmented
                      label="Tampilan"
                      value={view}
                      options={[
                        { value: "gantt" as View, label: "Gantt Chart" },
                        { value: "percent" as View, label: "Presentase" },
                      ].map((option) => (draft && option.value !== view ? { ...option, disabled: true, title: "Simpan atau batalkan perubahan dulu" } : option))}
                      onChange={setView}
                    />
                    <Segmented
                      label="Periode"
                      value={period}
                      options={[
                        { value: "week", label: "Mingguan" },
                        { value: "month", label: "Bulanan" },
                      ]}
                      onChange={setPeriod}
                    />
                    {canManage && (
                      <div className="flex gap-2 sm:ml-auto">
                        {draft ? (
                          <>
                            <Button type="button" variant="outline" className="h-10 bg-white" disabled={saving} onClick={() => (dirty ? setLeaving("") : setDraft(null))}>
                              Batal
                            </Button>
                            <Button type="button" className="h-10 bg-primary text-white hover:bg-primary-hover" disabled={saving} onClick={submit}>
                              <Save className="size-4" /> {saving ? "Menyimpan..." : "Simpan Schedule"}
                            </Button>
                          </>
                        ) : (
                          <Button
                            type="button"
                            className="h-10 bg-primary text-white hover:bg-primary-hover"
                            disabled={schedule.isFetching}
                            onClick={() => setDraft({ base: saved, plans: saved })}
                          >
                            <SquarePen className="size-4" /> Edit Schedule
                          </Button>
                        )}
                      </div>
                    )}
                  </div>

                  {visibleItems.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-neutral-border bg-white py-16 text-center text-sm text-ink-muted">Tidak ada pekerjaan yang cocok.</div>
                  ) : (
                    <ScheduleTable
                      items={visibleItems}
                      plans={plans}
                      parents={parents}
                      columns={columns}
                      period={period}
                      view={view}
                      today={todayOf()}
                      editing={!!draft}
                      showHint={!!draft && emptySchedule}
                      collapsed={query ? NO_COLLAPSE : collapsed}
                      query={query}
                      onCollapse={toggleCollapse}
                      onCollapseAll={(all) => setCollapsed(all ? new Set(items.filter((item) => !item.isLeaf).map((item) => item.id)) : new Set())}
                      onToggle={toggleWeeks}
                      onFill={fillWeeks}
                    />
                  )}

                  <div className="space-y-1 text-sm">
                    {draft && (
                      <p className="text-primary italic">
                        {view === "gantt"
                          ? "Klik kolom minggu/bulan sesuai rencana pelaksanaan. Klik lagi untuk membatalkan."
                          : `Alokasikan persentase volume pekerjaan pada setiap ${period === "week" ? "minggu" : "bulan"} sesuai rencana pelaksanaan.`}
                      </p>
                    )}
                    <p className="text-ink-muted">
                      Rencana hari ini {formatPercent(data.summary.plannedToday)}
                      {data.summary.planSource === "IDEAL" && " dari kurva ideal"}
                      {data.summary.incompleteCount > 0 && ` · ${data.summary.incompleteCount} dari ${data.summary.itemCount} pekerjaan belum dijadwalkan penuh`}
                    </p>
                  </div>
                </>
              )}
            </>
          )}
        </div>

        <ConfirmModal
          isOpen={leaving !== null}
          onClose={() => setLeaving(null)}
          onConfirm={() => {
            const target = leaving;
            setLeaving(null);
            setDraft(null);
            if (target) router.push(target);
          }}
          title="Buang Perubahan Jadwal"
          description={`${changed.length} pekerjaan sudah diubah dan belum disimpan. Perubahan itu akan hilang.`}
          cancelLabel="Lanjut Mengedit"
          confirmLabel="Buang"
        />
      </SidebarInset>
    </SidebarProvider>
  );
}
