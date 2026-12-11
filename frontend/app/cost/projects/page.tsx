"use client";

import { Building2, CheckCircle2, Construction, Plus, Search, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { PageHeader } from "@/components/PageHeader";
import { getBreadcrumbTrail } from "@/components/PageHeading";
import { PageIntro } from "@/components/PageIntro";
import { AppSidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TablePagination } from "@/components/ui/table-pagination";
import { COST_PROJECT_STATUS_LABEL, type CostProjectStatus, useCostProjectList } from "@/hooks/use-cost-projects";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { errorMessage } from "@/hooks/use-projects";
import { formatRupiah, formatRupiahCompact } from "@/lib/helper";
import { hasPermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { ProjectDialog } from "./components/project-dialog";
import { ProgressBar, ProjectStatusBadge, formatProjectDate } from "./components/project-status";

const ALL = "all";

function SummaryCard({ icon: Icon, label, value, title, loading }: { icon: LucideIcon; label: string; value: string; title?: string; loading: boolean }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-neutral-border bg-white p-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-surface text-primary">
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-ink-muted">{label}</p>
        {loading ? <Skeleton className="mt-1 h-6 w-20" /> : <p className="truncate text-lg font-semibold text-ink" title={title}>{value}</p>}
      </div>
    </div>
  );
}

/** Daftar proyek konstruksi. Mandor hanya melihat proyek tempat ia menjadi anggota (dibatasi backend). */
export default function CostProjectsPage() {
  const trail = getBreadcrumbTrail(usePathname());
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const canView = hasPermission(user, "cost.projects.view");
  const canManage = hasPermission(user, "cost.projects.manage");
  const [query, setQuery] = useState("");
  const search = useDebouncedValue(query.trim(), 300);
  const [status, setStatus] = useState<CostProjectStatus>();
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [creating, setCreating] = useState(false);
  const list = useCostProjectList({ page, limit, ...(search ? { search } : {}), ...(status ? { status } : {}) });
  const rows = list.data?.data ?? [];
  const summary = list.data?.summary;
  const filtered = Boolean(search || status);

  useEffect(() => {
    if (!isLoading && user && !canView) router.replace("/cost");
  }, [canView, isLoading, router, user]);

  if (!canView) return null;
  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <PageHeader title={trail.at(-1) ?? "Proyek Konstruksi"} breadcrumbs={trail} />
        <div className="space-y-4 p-4">
          <PageIntro
            icon={Construction}
            title="Proyek Konstruksi"
            description={
              canManage
                ? "Kelola proyek konstruksi, anggota tim lapangan, dan kategori CBS yang dipakai setiap proyek."
                : "Proyek konstruksi tempat Anda ditugaskan."
            }
          />

          <div className="grid gap-3 sm:grid-cols-3">
            <SummaryCard icon={Building2} label="Proyek berjalan" value={String(summary?.byStatus.ONGOING ?? 0)} loading={list.isLoading} />
            <SummaryCard icon={CheckCircle2} label="Proyek selesai" value={String(summary?.byStatus.FINISH ?? 0)} loading={list.isLoading} />
            <SummaryCard
              icon={Wallet}
              label={`Total anggaran (${summary?.totalProjects ?? 0} proyek)`}
              value={formatRupiahCompact(summary?.totalBudget ?? 0)}
              title={formatRupiah(summary?.totalBudget ?? 0)}
              loading={list.isLoading}
            />
          </div>

          <section className="space-y-4 rounded-xl border border-neutral-border bg-white p-4 sm:p-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative sm:w-80">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ink-muted" />
                  <Input
                    type="search"
                    value={query}
                    onChange={(event) => {
                      setQuery(event.target.value);
                      setPage(1);
                    }}
                    placeholder="Cari nama proyek atau lokasi"
                    aria-label="Cari nama proyek atau lokasi"
                    className="h-9 pl-8"
                  />
                </div>
                <Select
                  value={status ?? ALL}
                  onValueChange={(value) => {
                    setStatus(value === ALL ? undefined : (value as CostProjectStatus));
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="h-9 sm:w-44" aria-label="Filter status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>Semua status</SelectItem>
                    {Object.entries(COST_PROJECT_STATUS_LABEL).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {canManage && (
                <Button type="button" onClick={() => setCreating(true)} className="bg-primary text-white hover:bg-primary-hover">
                  <Plus className="size-4" />
                  Tambah Proyek
                </Button>
              )}
            </div>

            {list.isLoading ? (
              <Skeleton className="h-60 rounded-xl" />
            ) : list.isError ? (
              <div className="rounded-xl border border-dashed border-danger/40 py-12 text-center text-sm text-danger">
                {errorMessage(list.error, "Gagal memuat proyek.")}{" "}
                <button type="button" className="cursor-pointer font-medium underline" onClick={() => list.refetch()}>
                  Coba lagi
                </button>
              </div>
            ) : rows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-neutral-border py-12 text-center text-sm text-ink-muted">
                {filtered
                  ? "Tidak ada proyek yang cocok dengan filter."
                  : canManage
                    ? "Belum ada proyek konstruksi. Klik Tambah Proyek untuk membuat proyek pertama."
                    : "Anda belum ditugaskan ke proyek mana pun. Hubungi Project Manager untuk ditambahkan sebagai anggota."}
              </div>
            ) : (
              <div className={cn("overflow-x-auto rounded-xl border border-neutral-border", list.isFetching && "opacity-70")}>
                <Table className="min-w-[860px]">
                  <TableHeader>
                    <TableRow className="bg-neutral-surface">
                      <TableHead>Nama Proyek</TableHead>
                      <TableHead>Lokasi</TableHead>
                      <TableHead>Periode</TableHead>
                      <TableHead className="text-right">Anggaran</TableHead>
                      <TableHead>Progress</TableHead>
                      <TableHead>Anggota</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell className="max-w-xs">
                          <Link href={`/cost/projects/${row.id}`} className="font-medium break-words text-primary hover:underline">
                            {row.name}
                          </Link>
                        </TableCell>
                        <TableCell className="max-w-[200px] break-words">{row.location || "-"}</TableCell>
                        <TableCell className="whitespace-nowrap">
                          {formatProjectDate(row.startDate)} – {formatProjectDate(row.endDate)}
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap tabular-nums">{formatRupiah(Number(row.budget))}</TableCell>
                        <TableCell>
                          <ProgressBar value={Number(row.progress)} />
                        </TableCell>
                        <TableCell>{row._count.members} orang</TableCell>
                        <TableCell>
                          <ProjectStatusBadge status={row.status} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            {list.data && list.data.meta.total > 0 && (
              <TablePagination
                page={page}
                limit={limit}
                total={list.data.meta.total}
                totalPages={list.data.meta.totalPages}
                rowCount={rows.length}
                onPageChange={setPage}
                onLimitChange={(value) => {
                  setLimit(value);
                  setPage(1);
                }}
              />
            )}
          </section>
        </div>
        {creating && <ProjectDialog onClose={() => setCreating(false)} onSaved={(project) => router.push(`/cost/projects/${project.id}`)} />}
      </SidebarInset>
    </SidebarProvider>
  );
}
