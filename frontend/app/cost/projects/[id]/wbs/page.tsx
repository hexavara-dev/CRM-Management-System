"use client";

import { isAxiosError } from "axios";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  FileText,
  Folder,
  FolderOpen,
  FolderTree,
  ListChecks,
  MoveRight,
  Pencil,
  Plus,
  Receipt,
  Search,
  Trash2,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { PageHeader } from "@/components/PageHeader";
import { getBreadcrumbTrail } from "@/components/PageHeading";
import { AppSidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Input } from "@/components/ui/input";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { COST_CATEGORY_TYPE_LABEL } from "@/hooks/use-cost-master";
import { MAX_WBS_DEPTH, type CostWbsCategory, type CostWbsRow, useCostWbs, useCostWbsMutations } from "@/hooks/use-cost-wbs";
import { errorMessage } from "@/hooks/use-projects";
import { formatRupiah } from "@/lib/helper";
import { hasPermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { WbsItemDialog, type WbsDialogState } from "./components/wbs-item-dialog";
import { WbsMoveDialog } from "./components/wbs-move-dialog";

function SummaryCard({ icon: Icon, label, value, hint, hintTone = "muted" }: { icon: LucideIcon; label: string; value: string; hint?: string; hintTone?: "muted" | "danger" | "success" }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-neutral-border bg-white p-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-surface text-primary">
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-ink-muted">{label}</p>
        <p className="truncate text-lg font-semibold text-ink tabular-nums">{value}</p>
        {hint && <p className={cn("truncate text-xs", hintTone === "danger" ? "text-danger" : hintTone === "success" ? "text-success" : "text-ink-muted")}>{hint}</p>}
      </div>
    </div>
  );
}

function ActionButton({ icon: Icon, label, onClick, disabled, danger }: { icon: LucideIcon; label: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            disabled={disabled}
            onClick={onClick}
            className={danger ? "text-danger hover:bg-danger-bg hover:text-danger" : "text-ink-secondary hover:bg-primary-surface hover:text-primary"}
          >
            <Icon className="size-4" />
          </Button>
        </span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

const formatVolume = (row: CostWbsRow) => (Number(row.volume) ? `${Number(row.volume).toLocaleString("id-ID", { maximumFractionDigits: 3 })} ${row.unit ?? ""}`.trim() : "-");
const formatPercent = (value: number) => `${value.toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`;

/** Harga satuan = jumlah harga per kategori CBS; rinciannya di tooltip. */
function UnitPriceCell({ row, categories }: { row: CostWbsRow; categories: CostWbsCategory[] }) {
  if (!row.isLeaf) return null;
  if (!row.costs.length) return <span className="text-ink-subtle">-</span>;
  const sum = row.costs.reduce((total, cost) => total + Number(cost.unitCost), 0);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="cursor-help border-b border-dotted border-ink-subtle">{formatRupiah(sum)}</span>
      </TooltipTrigger>
      <TooltipContent side="left" className="block max-w-sm space-y-1">
        {row.costs.map((cost) => {
          const category = categories.find((item) => item.id === cost.categoryId);
          return (
            <span key={cost.categoryId} className="flex justify-between gap-4">
              <span>
                {category?.name ?? "Kategori"}
                {category && ` (${COST_CATEGORY_TYPE_LABEL[category.costType]})`}
              </span>
              <span className="tabular-nums">{formatRupiah(Number(cost.unitCost))}</span>
            </span>
          );
        })}
      </TooltipContent>
    </Tooltip>
  );
}

/** WBS proyek: pohon pekerjaan, bobot terhadap RAB, dan biaya. */
export default function CostWbsPage() {
  const { id } = useParams<{ id: string }>();
  const trail = getBreadcrumbTrail(usePathname());
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const canView = hasPermission(user, "cost.planning.view");
  const canManage = hasPermission(user, "cost.planning.manage");
  const wbs = useCostWbs(id);
  const { remove, move, reparent } = useCostWbsMutations(id);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState<WbsDialogState | null>(null);
  const [moving, setMoving] = useState<CostWbsRow | null>(null);
  const [deleting, setDeleting] = useState<CostWbsRow | null>(null);

  useEffect(() => {
    if (!isLoading && user && !canView) router.replace(`/cost/projects/${id}`);
  }, [canView, id, isLoading, router, user]);

  const data = wbs.data;
  const rows = useMemo(() => data?.items ?? [], [data]);

  // Posisi di antara saudara (untuk tombol naik/turun) dan jumlah turunan (untuk pesan hapus).
  const meta = useMemo(() => {
    const siblings = new Map<string | null, string[]>();
    for (const row of rows) siblings.set(row.parentId, [...(siblings.get(row.parentId) ?? []), row.id]);
    const descendants = new Map<string, number>();
    rows.forEach((row, index) => {
      let count = 0;
      for (let next = index + 1; next < rows.length && rows[next]!.level > row.level; next++) count++;
      descendants.set(row.id, count);
    });
    return { siblings, descendants };
  }, [rows]);

  const query = search.trim().toLowerCase();
  const visibleRows = useMemo(() => {
    if (query) {
      // Saat mencari: tampilkan baris yang cocok beserta seluruh induknya, abaikan status ciut.
      const byId = new Map(rows.map((row) => [row.id, row]));
      const keep = new Set<string>();
      for (const row of rows) {
        if (!`${row.code} ${row.description}`.toLowerCase().includes(query)) continue;
        for (let current: CostWbsRow | undefined = row; current && !keep.has(current.id); current = current.parentId ? byId.get(current.parentId) : undefined) {
          keep.add(current.id);
        }
      }
      return rows.filter((row) => keep.has(row.id));
    }
    const hiddenUnder: number[] = [];
    return rows.filter((row) => {
      while (hiddenUnder.length && hiddenUnder.at(-1)! >= row.level) hiddenUnder.pop();
      if (hiddenUnder.length) return false;
      if (collapsed.has(row.id)) hiddenUnder.push(row.level);
      return true;
    });
  }, [collapsed, query, rows]);

  if (!canView) return null;
  const notFound = isAxiosError(wbs.error) && wbs.error.response?.status === 404;
  const categories = data?.categories ?? [];
  const totalRab = Number(data?.summary.totalRab ?? 0);
  const difference = Number(data?.summary.difference ?? 0);
  const busy = move.isPending || remove.isPending || reparent.isPending;
  const toggle = (rowId: string) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(rowId)) next.delete(rowId);
      else next.add(rowId);
      return next;
    });

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <PageHeader title="WBS" breadcrumbs={[...trail, data?.project.name ?? "Detail", "WBS"]} />
        <div className="space-y-4 p-4">
          <div>
            <h1 className="text-2xl font-bold text-primary-pressed">WBS (Work Breakdown Structure)</h1>
            <p className="text-primary">Susun struktur pekerjaan dan anggaran proyek di sini</p>
          </div>

          {wbs.isLoading ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                {Array.from({ length: 5 }, (_, index) => (
                  <Skeleton key={index} className="h-20 rounded-xl" />
                ))}
              </div>
              <Skeleton className="h-72 rounded-xl" />
            </div>
          ) : wbs.isError || !data ? (
            <div className="rounded-xl border border-dashed border-neutral-border bg-white py-16 text-center text-sm text-ink-muted">
              {notFound ? "Proyek tidak ditemukan atau Anda tidak ditugaskan ke proyek ini." : errorMessage(wbs.error, "Gagal memuat WBS.")}
              {!notFound && (
                <button type="button" className="ml-1 cursor-pointer font-medium text-danger underline" onClick={() => wbs.refetch()}>
                  Coba lagi
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                <SummaryCard icon={FolderTree} label="Total WBS" value={String(data.summary.itemCount)} hint="Seluruh pekerjaan" />
                <SummaryCard icon={ListChecks} label="Total Work Item" value={String(data.summary.leafCount)} hint="Pekerjaan paling bawah" />
                <SummaryCard
                  icon={Wallet}
                  label="Total Anggaran (RAB)"
                  value={formatRupiah(totalRab)}
                  hint={`${difference < 0 ? "Melebihi" : "Sisa"} anggaran ${formatRupiah(Math.abs(difference))}`}
                  hintTone={difference < 0 ? "danger" : "success"}
                />
                <SummaryCard
                  icon={Receipt}
                  label="Realisasi Biaya"
                  value={formatRupiah(Number(data.summary.realization ?? 0))}
                  hint={totalRab > 0 ? `${formatPercent((Number(data.summary.realization ?? 0) / totalRab) * 100)} dari RAB` : "Cost out disetujui"}
                />
                <SummaryCard icon={TrendingUp} label="Progress WBS" value={formatPercent(Number(data.summary.progress ?? 0))} hint="Progress fisik proyek" />
              </div>

              <section className="space-y-4 rounded-xl border border-neutral-border bg-white p-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="relative w-full lg:max-w-sm">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-subtle" />
                    <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search" aria-label="Cari pekerjaan" className="pl-9" />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" size="action" disabled={!rows.length || !!query} onClick={() => setCollapsed(new Set())}>
                      <ChevronsUpDown className="size-4" />
                      Expand Semua
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="action"
                      disabled={!rows.length || !!query}
                      onClick={() => setCollapsed(new Set(rows.filter((row) => !row.isLeaf).map((row) => row.id)))}
                    >
                      <ChevronsDownUp className="size-4" />
                      Collapse Semua
                    </Button>
                    {canManage && (
                      <Button type="button" size="action" onClick={() => setDialog({ mode: "create", parent: null })}>
                        <Plus className="size-4" />
                        Tambah Parent
                      </Button>
                    )}
                  </div>
                </div>

                {rows.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-neutral-border py-12 text-center text-sm text-ink-muted">
                    Belum ada pekerjaan.{" "}
                    {canManage && "Klik Tambah Parent untuk mulai menyusun WBS. Harga per kategori CBS bisa diisi kemudian."}
                  </div>
                ) : visibleRows.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-neutral-border py-12 text-center text-sm text-ink-muted">Tidak ada pekerjaan yang cocok.</div>
                ) : (
                  <div className={cn("overflow-x-auto rounded-xl border border-neutral-border", busy && "opacity-70")}>
                    <Table className="min-w-[860px]">
                      <TableHeader>
                        <TableRow className="bg-neutral-surface">
                          <TableHead className="w-24">Kode</TableHead>
                          <TableHead className="min-w-64">Nama Pekerjaan</TableHead>
                          <TableHead className="text-right">Bobot</TableHead>
                          <TableHead className="text-right">Volume</TableHead>
                          <TableHead className="text-right">Harga Satuan</TableHead>
                          <TableHead className="text-right">Total Cost</TableHead>
                          {canManage && <TableHead className="w-52 border-l border-neutral-border text-center">Aksi</TableHead>}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {visibleRows.map((row) => {
                          const siblings = meta.siblings.get(row.parentId) ?? [];
                          const position = siblings.indexOf(row.id);
                          const isCollapsed = !query && collapsed.has(row.id);
                          const FolderIcon = isCollapsed ? Folder : FolderOpen;
                          // Induk yang terbuka tidak menampilkan ringkasan; anak-anaknya sudah terlihat.
                          const showSummary = row.isLeaf || isCollapsed;
                          return (
                            <TableRow key={row.id} className={cn(!row.isLeaf && "bg-neutral-surface/60 font-semibold")}>
                              <TableCell className="text-ink-secondary tabular-nums">{row.code}</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1.5" style={{ paddingLeft: (row.level - 1) * 20 }}>
                                  {row.isLeaf ? (
                                    <span className="w-5 shrink-0" />
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => toggle(row.id)}
                                      disabled={!!query}
                                      aria-label={isCollapsed ? `Buka ${row.description}` : `Ciutkan ${row.description}`}
                                      className="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded text-ink-secondary hover:bg-neutral-border disabled:cursor-default"
                                    >
                                      {isCollapsed ? <ChevronRight className="size-4" /> : <ChevronDown className="size-4" />}
                                    </button>
                                  )}
                                  {row.isLeaf ? <FileText className="size-4 shrink-0 text-ink-muted" /> : <FolderIcon className="size-4 shrink-0 text-primary" />}
                                  <span className="break-words text-ink">{row.description}</span>
                                </div>
                              </TableCell>
                              <TableCell className="text-right tabular-nums">{!showSummary ? null : totalRab > 0 ? formatPercent((Number(row.total) / totalRab) * 100) : "-"}</TableCell>
                              <TableCell className="text-right whitespace-nowrap tabular-nums">{row.isLeaf ? formatVolume(row) : ""}</TableCell>
                              <TableCell className="text-right whitespace-nowrap tabular-nums">
                                <UnitPriceCell row={row} categories={categories} />
                              </TableCell>
                              <TableCell className="text-right whitespace-nowrap tabular-nums">{showSummary && formatRupiah(Number(row.total))}</TableCell>
                              {canManage && (
                                <TableCell className="border-l border-neutral-border text-center font-normal">
                                  <div className="flex justify-center gap-0.5">
                                    <ActionButton icon={Plus} label={row.level >= MAX_WBS_DEPTH ? `Maks. ${MAX_WBS_DEPTH} tingkat` : "Tambah Sub"} disabled={busy || row.level >= MAX_WBS_DEPTH} onClick={() => setDialog({ mode: "create", parent: row })} />
                                    <ActionButton icon={Pencil} label="Edit" disabled={busy} onClick={() => setDialog({ mode: "edit", row })} />
                                    <ActionButton icon={MoveRight} label="Pindahkan" disabled={busy} onClick={() => setMoving(row)} />
                                    <ActionButton icon={ArrowUp} label="Naikkan" disabled={busy || position <= 0} onClick={() => move.mutate({ id: row.id, direction: "up" })} />
                                    <ActionButton icon={ArrowDown} label="Turunkan" disabled={busy || position === siblings.length - 1} onClick={() => move.mutate({ id: row.id, direction: "down" })} />
                                    <ActionButton icon={Trash2} label="Delete" danger disabled={busy} onClick={() => setDeleting(row)} />
                                  </div>
                                </TableCell>
                              )}
                            </TableRow>
                          );
                        })}
                      </TableBody>
                      <TableFooter>
                        <TableRow className="bg-neutral-focus font-semibold">
                          <TableCell colSpan={2}>Total</TableCell>
                          <TableCell className="text-right tabular-nums">{totalRab > 0 ? "100%" : "-"}</TableCell>
                          <TableCell colSpan={2} />
                          <TableCell className="text-right whitespace-nowrap tabular-nums">{formatRupiah(totalRab)}</TableCell>
                          {canManage && <TableCell className="border-l border-neutral-border" />}
                        </TableRow>
                      </TableFooter>
                    </Table>
                  </div>
                )}
              </section>
            </>
          )}
        </div>

        {dialog && data && <WbsItemDialog projectId={id} state={dialog} categories={categories} onClose={() => setDialog(null)} />}
        {moving && <WbsMoveDialog projectId={id} row={moving} rows={rows} onClose={() => setMoving(null)} />}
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
          title="Hapus Pekerjaan"
          description={
            deleting
              ? `Hapus ${deleting.code} "${deleting.description}"${
                  meta.descendants.get(deleting.id) ? ` beserta ${meta.descendants.get(deleting.id)} sub-pekerjaannya` : ""
                }? Biaya RAB di dalamnya ikut terhapus.`
              : ""
          }
          confirmLabel="Hapus"
          loading={remove.isPending}
        />
      </SidebarInset>
    </SidebarProvider>
  );
}
