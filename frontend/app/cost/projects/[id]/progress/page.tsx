"use client";

import { isAxiosError } from "axios";
import { Activity, CalendarCheck, Gauge, History, Info, ListChecks, Plus, Target, Trash2, TrendingUp, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { PageHeader } from "@/components/PageHeader";
import { getBreadcrumbTrail } from "@/components/PageHeading";
import { AppSidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { type CostProgressReport, useCostProgress, useCostProgressMutations, useCostProgressReports } from "@/hooks/use-cost-progress";
import { useCostBudgetLabel } from "@/hooks/use-cost-projects";
import { errorMessage } from "@/hooks/use-projects";
import { formatRupiah } from "@/lib/helper";
import { hasPermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { ProgressBar } from "../../components/project-status";
import { ProgressDialog } from "./components/progress-dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SCurve } from "./components/s-curve";

function SummaryCard({ icon: Icon, label, value, note, tone = "blue" }: { icon: LucideIcon; label: string; value: string; note?: string; tone?: "blue" | "green" | "red" | "gray" }) {
  const toneClass = { blue: "bg-primary-surface text-primary", green: "bg-success-bg text-success", red: "bg-danger-bg text-danger", gray: "bg-neutral-focus text-ink-secondary" }[tone];
  return (
    <div className="flex items-center gap-3 rounded-xl border border-neutral-border bg-white p-4">
      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", toneClass)}>
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-ink-muted">{label}</p>
        <p className={cn("truncate text-lg font-semibold tabular-nums", tone === "red" ? "text-danger" : tone === "green" ? "text-success" : "text-ink")}>{value}</p>
        {note && <p className="text-xs text-ink-muted">{note}</p>}
      </div>
    </div>
  );
}

function Section({ icon: Icon, title, subtitle, info, action, children }: { icon: LucideIcon; title: string; subtitle?: string; info?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-4 rounded-xl border border-neutral-border bg-white p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
            <Icon className="size-4 text-primary" />
            {title}
            {info && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button type="button" className="cursor-help text-ink-muted hover:text-ink" aria-label={`Cara hitung ${title}`}>
                    <Info className="size-4" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-sm space-y-1.5 text-xs leading-relaxed font-normal">
                  {info}
                </TooltipContent>
              </Tooltip>
            )}
          </h2>
          {subtitle && <p className="text-sm text-ink-muted">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => (
  <div className="rounded-xl border border-dashed border-neutral-border py-12 text-center text-sm text-ink-muted">{children}</div>
);
const formatPercent = (value: string | number) => `${Number(value).toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`;
const formatVolume = (value: string) => Number(value).toLocaleString("id-ID", { maximumFractionDigits: 3 });
const formatDate = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

/** Progres pekerjaan proyek: ringkasan, kurva S, progres per pekerjaan dan termin, serta riwayat laporan dengan foto. */
export default function CostProgressPage() {
  const { id } = useParams<{ id: string }>();
  const budgetLabel = useCostBudgetLabel(id);
  const trail = getBreadcrumbTrail(usePathname());
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const canView = hasPermission(user, "cost.progress.view");
  const canCreate = hasPermission(user, "cost.progress.create");
  const overview = useCostProgress(id);
  const history = useCostProgressReports(id);
  const { remove } = useCostProgressMutations(id);
  const [recording, setRecording] = useState(false);
  /** Titik kurva S: per minggu atau di akhir setiap bulan. */
  const [curvePeriod, setCurvePeriod] = useState<"week" | "month">("week");
  const [deleting, setDeleting] = useState<CostProgressReport | null>(null);

  useEffect(() => {
    if (!isLoading && user && !canView) router.replace(`/cost/projects/${id}`);
  }, [canView, id, isLoading, router, user]);

  if (!canView) return null;
  const data = overview.data;
  const notFound = isAxiosError(overview.error) && overview.error.response?.status === 404;
  const items = data?.items ?? [];
  // Bobot sama dengan backend (projectProgress): nilai RAB ÷ total RAB pekerjaan bervolume, rata bila RAB masih 0.
  const measurable = items.filter((item) => Number(item.volume) > 0);
  const totalRab = measurable.reduce((sum, item) => sum + Number(item.total), 0);
  const weightOf = (item: (typeof items)[number]) =>
    Number(item.volume) > 0 ? (totalRab > 0 ? (Number(item.total) / totalRab) * 100 : 100 / measurable.length) : null;
  const termins = data?.termins ?? [];
  const reports = history.data?.reports ?? [];
  const deviation = Number(data?.summary.deviation ?? 0);
  const isLate = data?.summary.status === "LATE";
  const fromSchedule = data?.summary.planSource === "SCHEDULE";
  const canRecord = items.some((item) => Number(item.volume) > 0 && Number(item.remaining) > 0);

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <PageHeader title="Progress" breadcrumbs={[...trail, data?.project.name ?? "Detail", "Progress"]} />
        <div className="space-y-4 p-4">

          {overview.isLoading ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map((item) => (
                  <Skeleton key={item} className="h-20 rounded-xl" />
                ))}
              </div>
              <Skeleton className="h-80 rounded-xl" />
              <Skeleton className="h-48 rounded-xl" />
            </div>
          ) : overview.isError || !data ? (
            <div className="rounded-xl border border-dashed border-neutral-border bg-white py-16 text-center text-sm text-ink-muted">
              {notFound ? "Proyek tidak ditemukan atau Anda tidak ditugaskan ke proyek ini." : errorMessage(overview.error, "Gagal memuat progres.")}
              {!notFound && (
                <button type="button" className="ml-1 cursor-pointer font-medium text-danger underline" onClick={() => overview.refetch()}>
                  Coba lagi
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <SummaryCard icon={Gauge} label="Progres aktual" value={formatPercent(data.summary.progress)} note={`${data.summary.completedItems} dari ${data.summary.itemCount} pekerjaan selesai`} />
                <SummaryCard icon={Target} label="Rencana hari ini" value={formatPercent(data.summary.plannedToday)} note={fromSchedule ? "Dari Schedule Timeline" : "Dari kurva S standar"} tone="gray" />
                <SummaryCard
                  icon={TrendingUp}
                  label="Selisih"
                  value={`${deviation > 0 ? "+" : ""}${formatPercent(deviation)}`}
                  note={isLate ? "Terlambat dari rencana" : deviation < 0 ? "On Track, sedikit di bawah rencana" : deviation > 0 ? "Lebih cepat dari rencana" : "Sesuai rencana"}
                  tone={isLate ? "red" : "green"}
                />
                <SummaryCard
                  icon={CalendarCheck}
                  label="Laporan terakhir"
                  value={data.summary.lastReportDate ? formatDate(data.summary.lastReportDate) : "Belum ada"}
                  note={`${data.summary.reportCount} laporan`}
                  tone="gray"
                />
              </div>

              <Section
                icon={Activity}
                title="Kurva S"
                subtitle={`Garis biru: progres aktual dari laporan lapangan. Garis putus-putus: rencana dari ${fromSchedule ? "Schedule Timeline" : "kurva S standar"}, ${formatDate(data.project.startDate)} – ${formatDate(data.project.endDate)}.`}
                info={
                  <>
                    <p>
                      <b>Aktual</b> = Σ (bobot pekerjaan × progres pekerjaan), dihitung ulang setiap ada laporan progres.
                    </p>
                    {fromSchedule ? (
                      <p>
                        <b>Rencana</b> = Σ (bobot pekerjaan × persentase terjadwal sampai tanggal itu) dari Schedule Timeline.
                        Minggu yang sedang berjalan dihitung sebanding harinya.
                      </p>
                    ) : (
                      <p>
                        <b>Rencana</b> memakai kurva S standar (lambat di awal, cepat di tengah, melambat di akhir) dari
                        tanggal mulai dan selesai proyek. Setelah semua pekerjaan terjadwal 100%, rencana otomatis memakai
                        Schedule Timeline.
                      </p>
                    )}
                    <p>Selisih positif berarti lebih cepat dari rencana. Tertinggal lebih dari 5% berarti terlambat.</p>
                  </>
                }
                action={
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Tabs value={curvePeriod} onValueChange={(value) => setCurvePeriod(value as "week" | "month")}>
                      <TabsList aria-label="Periode kurva S" className="h-10">
                        <TabsTrigger value="week">Mingguan</TabsTrigger>
                        <TabsTrigger value="month">Bulanan</TabsTrigger>
                      </TabsList>
                    </Tabs>
                    {canCreate && (
                      <Button
                        type="button"
                        onClick={() => setRecording(true)}
                        disabled={!canRecord}
                        title={!canRecord ? "Tidak ada pekerjaan yang bisa dilaporkan" : undefined}
                        className="shrink-0 bg-primary text-white hover:bg-primary-hover"
                      >
                        <Plus className="size-4" />
                        Catat Progress
                      </Button>
                    )}
                  </div>
                }
              >
                {items.length === 0 ? (
                  <Empty>
                    Belum ada pekerjaan.{" "}
                    {hasPermission(user, "cost.planning.view") && (
                      <>
                        <Link href={`/cost/projects/${id}/wbs`} className="font-medium text-primary hover:underline">
                          Susun WBS & {budgetLabel}
                        </Link>{" "}
                        terlebih dahulu.
                      </>
                    )}
                  </Empty>
                ) : (
                  <>
                    {data.summary.incompleteCount > 0 && (
                      <p className="rounded-lg bg-warning-bg px-3 py-2 text-sm text-warning">
                        {data.summary.incompleteCount} dari {data.summary.plannableCount} pekerjaan belum dijadwalkan penuh, jadi rencana masih memakai kurva S standar.
                        {hasPermission(user, "cost.planning.view") && (
                          <>
                            {" "}
                            <Link href={`/cost/projects/${id}/schedule`} className="font-medium underline">
                              Buka Schedule Timeline
                            </Link>
                          </>
                        )}
                      </p>
                    )}
                    <SCurve curve={curvePeriod === "month" ? (data.curveMonthly ?? data.curve) : data.curve} planSource={data.summary.planSource} period={curvePeriod} />
                  </>
                )}
              </Section>

              <Section
                icon={ListChecks}
                title="Progres per Pekerjaan"
                subtitle={`Pekerjaan dengan nilai ${budgetLabel} lebih besar punya bobot lebih besar terhadap progres proyek.`}
                info={
                  <>
                    <p>
                      <b>Progres</b> = Dikerjakan ÷ Volume (maks. 100%).
                    </p>
                    <p>
                      <b>Bobot</b> = {budgetLabel} pekerjaan ÷ total {budgetLabel}. Bila {budgetLabel} masih 0, semua pekerjaan berbobot sama.
                      Pekerjaan bervolume 0 tidak dihitung.
                    </p>
                    <p>
                      <b>Progres proyek</b> = Σ (Bobot × Progres).
                    </p>
                  </>
                }
              >
                {items.length === 0 ? (
                  <Empty>Belum ada pekerjaan.</Empty>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-neutral-border">
                    <Table className="min-w-[760px]">
                      <TableHeader>
                        <TableRow className="bg-neutral-surface">
                          <TableHead className="w-16">Kode</TableHead>
                          <TableHead className="min-w-48">Pekerjaan</TableHead>
                          <TableHead className="text-right">Bobot</TableHead>
                          <TableHead className="text-right">Volume</TableHead>
                          <TableHead className="text-right">Dikerjakan</TableHead>
                          <TableHead className="text-right">Sisa</TableHead>
                          <TableHead className="w-48">Progres</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {items.map((item) => (
                          <TableRow key={item.id}>
                            <TableCell className="text-ink-secondary tabular-nums">{item.code}</TableCell>
                            <TableCell className="break-words">{item.description}</TableCell>
                            <TableCell className="text-right whitespace-nowrap tabular-nums">
                              {(() => {
                                const weight = weightOf(item);
                                return weight === null ? "-" : formatPercent(weight);
                              })()}
                            </TableCell>
                            <TableCell className="text-right whitespace-nowrap tabular-nums">
                              {formatVolume(item.volume)} {item.unit}
                            </TableCell>
                            <TableCell className="text-right whitespace-nowrap tabular-nums">{formatVolume(item.done)}</TableCell>
                            <TableCell className="text-right whitespace-nowrap tabular-nums">{formatVolume(item.remaining)}</TableCell>
                            <TableCell>
                              <ProgressBar value={Number(item.percent)} />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </Section>

              <Section
                icon={Target}
                title="Realisasi per Termin"
                subtitle={
                  data.project.isTerminByProgress
                    ? "Pekerjaan yang selesai mengisi Termin 1 lebih dulu, sisanya baru masuk termin berikutnya. Termin siap ditagih bila progres proyek mencapai syaratnya."
                    : "Pekerjaan yang selesai mengisi Termin 1 lebih dulu, sisanya baru masuk termin berikutnya."
                }
                info={
                  <>
                    <p>
                      <b>Harga per satuan</b> = {budgetLabel} pekerjaan ÷ volume pekerjaan.
                    </p>
                    <p>
                      <b>Nilai Rencana</b> = Σ (volume yang dialokasikan ke termin × harga per satuan).
                    </p>
                    <p>
                      <b>Nilai Dikerjakan</b> = Σ (volume terlaporkan yang masuk ke termin × harga per satuan). Volume
                      terlaporkan diisikan berurutan: Termin 1 dipenuhi dulu, kelebihannya ke termin berikutnya.
                    </p>
                    <p>
                      <b>Realisasi</b> = Nilai Dikerjakan ÷ Nilai Rencana.
                    </p>
                  </>
                }
              >
                {termins.length === 0 ? (
                  <Empty>Belum ada termin.</Empty>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-neutral-border">
                    <Table className="min-w-[680px]">
                      <TableHeader>
                        <TableRow className="bg-neutral-surface">
                          <TableHead>Termin</TableHead>
                          {data.project.isTerminByProgress && <TableHead className="text-right">Syarat Progres</TableHead>}
                          <TableHead className="text-right">Nilai Rencana</TableHead>
                          <TableHead className="text-right">Nilai Dikerjakan</TableHead>
                          <TableHead className="w-48">Realisasi</TableHead>
                          {data.project.isTerminByProgress && <TableHead>Penagihan</TableHead>}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {termins.map((termin) => (
                          <TableRow key={termin.id}>
                            <TableCell className={cn("font-medium whitespace-nowrap", termin.category === "ADENDUM" && "text-[#6941C6]")}>{termin.label}</TableCell>
                            {data.project.isTerminByProgress && (
                              <TableCell className="text-right tabular-nums">{termin.progressPercent ? formatPercent(termin.progressPercent) : "-"}</TableCell>
                            )}
                            <TableCell className="text-right whitespace-nowrap tabular-nums">{formatRupiah(Number(termin.plannedValue))}</TableCell>
                            <TableCell className="text-right whitespace-nowrap tabular-nums">{formatRupiah(Number(termin.doneValue))}</TableCell>
                            <TableCell>
                              <ProgressBar value={Number(termin.percent)} />
                            </TableCell>
                            {data.project.isTerminByProgress && (
                              <TableCell>
                                {termin.readyToBill ? (
                                  <span className="inline-flex rounded-full bg-success-bg px-2 py-0.5 text-xs font-medium whitespace-nowrap text-success">Siap ditagih</span>
                                ) : termin.category === "TERMIN" ? (
                                  <span className="inline-flex rounded-full bg-neutral-focus px-2 py-0.5 text-xs font-medium whitespace-nowrap text-ink-secondary">Belum</span>
                                ) : (
                                  <span className="text-ink-subtle">-</span>
                                )}
                              </TableCell>
                            )}
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </Section>

              <Section icon={History} title="Riwayat Laporan" subtitle="Laporan terbaru di atas. Hapus laporan untuk mengoreksi lalu catat ulang.">
                {history.isLoading ? (
                  <Skeleton className="h-32 rounded-xl" />
                ) : history.isError ? (
                  <Empty>
                    {errorMessage(history.error, "Gagal memuat riwayat.")}
                    <button type="button" className="ml-1 cursor-pointer font-medium text-danger underline" onClick={() => history.refetch()}>
                      Coba lagi
                    </button>
                  </Empty>
                ) : reports.length === 0 ? (
                  <Empty>Belum ada laporan progres. {canCreate && canRecord ? "Klik Catat Progress untuk melaporkan pekerjaan yang selesai." : ""}</Empty>
                ) : (
                  <ul className="divide-y divide-[#EEF2F6] rounded-xl border border-neutral-border">
                    {reports.map((report) => (
                      <li key={report.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 space-y-1">
                          <p className="text-sm font-medium break-words text-ink">
                            <span className="text-ink-secondary tabular-nums">{report.wbsItem.code}</span> {report.wbsItem.description} ·{" "}
                            <span className="tabular-nums">
                              +{formatVolume(report.volume)} {report.wbsItem.unit}
                            </span>
                          </p>
                          <p className="text-sm break-words text-ink-secondary">{report.description}</p>
                          <p className="text-xs text-ink-subtle">
                            {formatDate(report.reportDate)} · {report.reportedBy?.name ?? "-"}
                          </p>
                          <div className="flex flex-wrap gap-2 pt-1">
                            {report.photos.map((photo) => (
                              <a key={photo.id} href={photo.fileUrl} target="_blank" rel="noreferrer" title={photo.fileName} className="block size-16 overflow-hidden rounded-lg border border-neutral-border">
                                {/* eslint-disable-next-line @next/next/no-img-element -- file upload dilindungi sesi, dibuka langsung dari server */}
                                <img src={photo.fileUrl} alt={photo.fileName} className="size-full object-cover" loading="lazy" />
                              </a>
                            ))}
                          </div>
                        </div>
                        {report.canDelete && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Hapus laporan ${report.wbsItem.description} ${formatDate(report.reportDate)}`}
                            className="shrink-0 self-end text-danger hover:text-danger sm:self-start"
                            onClick={() => setDeleting(report)}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
            </>
          )}
        </div>

        {recording && data && <ProgressDialog projectId={id} data={data} onClose={() => setRecording(false)} />}
        <ConfirmModal
          isOpen={!!deleting}
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            if (!deleting) return;
            try {
              await remove.mutateAsync(deleting.id);
              setDeleting(null);
            } catch {
              // Pesan error ditampilkan oleh mutation.
            }
          }}
          title="Hapus Laporan Progres"
          description={
            deleting
              ? `Hapus laporan ${deleting.wbsItem.description} tanggal ${formatDate(deleting.reportDate)} (+${formatVolume(deleting.volume)} ${deleting.wbsItem.unit ?? ""})? Fotonya ikut terhapus dan progres proyek dihitung ulang.`
              : ""
          }
          confirmLabel="Hapus"
          loading={remove.isPending}
        />
      </SidebarInset>
    </SidebarProvider>
  );
}
