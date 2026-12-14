"use client";

import { Plus, ReceiptText, Search, SlidersHorizontal, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { PageHeader } from "@/components/PageHeader";
import { getBreadcrumbTrail } from "@/components/PageHeading";
import { AppSidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TablePagination } from "@/components/ui/table-pagination";
import { COST_PROJECT_STATUS_LABEL, type CostProjectStatus, useCostProjectList } from "@/hooks/use-cost-projects";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { errorMessage } from "@/hooks/use-projects";
import { formatRupiah } from "@/lib/helper";
import { hasPermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { ProjectCard } from "./components/project-card";
import { ProjectWizard } from "./components/project-wizard";
import { ProgressBar, ProjectStatusBadge, formatProjectDate } from "./components/project-status";

const ALL = "all";
const PAGE_SIZES = [9, 18, 36];
const STATUS_ORDER: CostProjectStatus[] = ["CANCELED", "HOLD", "MAINTENANCE", "CLOSED", "ONGOING", "FINISH"];
const STATUS_DOT: Record<CostProjectStatus, string> = {
  CANCELED: "bg-ink",
  HOLD: "bg-primary",
  MAINTENANCE: "bg-primary/50",
  CLOSED: "bg-ink-secondary",
  ONGOING: "bg-primary",
  FINISH: "bg-primary-surface",
};

function AmountCard({
  icon: Icon,
  label,
  value,
  note,
  loading,
}: {
  icon: LucideIcon;
  label: string;
  value: number;
  note?: string;
  loading: boolean;
}) {
  return (
    <div className="rounded-xl border border-neutral-border bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-primary">{label}</p>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-surface text-primary">
          <Icon className="size-5" />
        </span>
      </div>
      {loading ? (
        <Skeleton className="mt-2 h-8 w-40" />
      ) : (
        <p className="mt-2 truncate text-xl leading-tight font-bold text-primary-pressed" title={formatRupiah(value)}>
          {formatRupiah(value)}
        </p>
      )}
      {note && !loading && <p className="mt-2 truncate text-sm text-primary">{note}</p>}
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
  const [limit, setLimit] = useState(PAGE_SIZES[0]);
  const [view, setView] = useState<"gallery" | "table">("gallery");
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
        <PageHeader title={trail.at(-1) ?? "Project Tracking"} breadcrumbs={trail} />
        <div className="flex flex-1 flex-col gap-4 p-4">
          <div className="grid gap-3 lg:grid-cols-[1fr_1fr_2fr]">
            <AmountCard icon={Wallet} label="Total Budget" value={summary?.totalBudget ?? 0} loading={list.isLoading} />
            <AmountCard
              icon={ReceiptText}
              label="Total Realisasi"
              value={summary?.totalRealization ?? 0}
              note={`${formatRupiah(summary?.totalRequest ?? 0)} (Request)`}
              loading={list.isLoading}
            />
            <div className="rounded-xl border border-neutral-border bg-white p-4">
              <p className="text-sm font-semibold tracking-wide text-primary uppercase">Status Project</p>
              <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3">
                {STATUS_ORDER.map((key) => (
                  <div key={key} className="flex items-center justify-between gap-2 border-b border-neutral-focus pb-1.5 text-sm">
                    <span className="flex min-w-0 items-center gap-2 text-ink-secondary">
                      <span className={cn("size-2 shrink-0 rounded-full", STATUS_DOT[key])} aria-hidden="true" />
                      <span className="truncate">{COST_PROJECT_STATUS_LABEL[key]}</span>
                    </span>
                    {list.isLoading ? (
                      <Skeleton className="h-4 w-4" />
                    ) : (
                      <span className="font-semibold text-ink tabular-nums">{summary?.byStatus[key] ?? 0}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="flex rounded-lg border border-neutral-border bg-white p-0.5" role="group" aria-label="Tampilan">
                {(["gallery", "table"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={view === value}
                    onClick={() => setView(value)}
                    className={cn(
                      "cursor-pointer rounded-md px-4 py-1.5 text-sm font-medium transition-colors",
                      view === value ? "bg-primary-surface text-primary" : "text-ink-muted hover:text-ink",
                    )}
                  >
                    {value === "gallery" ? "Gallery" : "Table"}
                  </button>
                ))}
              </div>
              <div className="relative sm:w-80">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ink-muted" />
                <Input
                  type="search"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Search"
                  aria-label="Cari nama proyek atau lokasi"
                  className="h-9 bg-white pl-8"
                />
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="outline" size="icon" className="relative size-9" aria-label="Filter status">
                    <SlidersHorizontal className="size-4" />
                    {status && <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-primary" aria-hidden="true" />}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-48">
                  <DropdownMenuLabel>Status</DropdownMenuLabel>
                  <DropdownMenuRadioGroup
                    value={status ?? ALL}
                    onValueChange={(value) => {
                      setStatus(value === ALL ? undefined : (value as CostProjectStatus));
                      setPage(1);
                    }}
                  >
                    <DropdownMenuRadioItem value={ALL}>Semua status</DropdownMenuRadioItem>
                    {STATUS_ORDER.map((key) => (
                      <DropdownMenuRadioItem key={key} value={key}>
                        {COST_PROJECT_STATUS_LABEL[key]}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            {canManage && (
              <Button type="button" onClick={() => setCreating(true)} size="action">
                <Plus className="size-4" />
                Create New Project
              </Button>
            )}
          </div>

          <section className={cn("flex flex-1 flex-col gap-4", list.isFetching && !list.isLoading && "opacity-70")}>
            {list.isLoading ? (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 3 }, (_, index) => (
                  <Skeleton key={index} className="h-80 rounded-xl" />
                ))}
              </div>
            ) : list.isError ? (
              <div className="rounded-xl border border-dashed border-danger/40 py-12 text-center text-sm text-danger">
                {errorMessage(list.error, "Gagal memuat proyek.")}{" "}
                <button type="button" className="cursor-pointer font-medium underline" onClick={() => list.refetch()}>
                  Coba lagi
                </button>
              </div>
            ) : rows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-neutral-border bg-white py-12 text-center text-sm text-ink-muted">
                {filtered
                  ? "Tidak ada proyek yang cocok dengan filter."
                  : canManage
                    ? "Belum ada proyek konstruksi. Klik Create New Project untuk membuat proyek pertama."
                    : "Anda belum ditugaskan ke proyek mana pun. Hubungi Project Manager untuk ditambahkan sebagai anggota."}
              </div>
            ) : view === "gallery" ? (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {rows.map((row) => (
                  <ProjectCard key={row.id} project={row} />
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-neutral-border bg-white">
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
                className="mt-auto"
                page={page}
                limit={limit}
                total={list.data.meta.total}
                totalPages={list.data.meta.totalPages}
                rowCount={rows.length}
                pageSizes={PAGE_SIZES}
                onPageChange={setPage}
                onLimitChange={(value) => {
                  setLimit(value);
                  setPage(1);
                }}
              />
            )}
          </section>
        </div>
        {creating && <ProjectWizard onClose={() => setCreating(false)} onSaved={(project) => router.push(`/cost/projects/${project.id}`)} />}
      </SidebarInset>
    </SidebarProvider>
  );
}
