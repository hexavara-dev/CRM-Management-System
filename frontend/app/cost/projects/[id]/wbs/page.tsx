"use client";

import { isAxiosError } from "axios";
import { ArrowDown, ArrowLeft, ArrowUp, ChevronDown, ChevronRight, ListTree, Pencil, Plus, Scale, Trash2, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { PageHeader } from "@/components/PageHeader";
import { getBreadcrumbTrail } from "@/components/PageHeading";
import { AppSidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { COST_CATEGORY_TYPE_LABEL } from "@/hooks/use-cost-master";
import { MAX_WBS_DEPTH, type CostWbsRow, useCostWbs, useCostWbsMutations } from "@/hooks/use-cost-wbs";
import { errorMessage } from "@/hooks/use-projects";
import { formatRupiah } from "@/lib/helper";
import { hasPermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { WbsItemDialog, type WbsDialogState } from "./components/wbs-item-dialog";

function SummaryCard({ icon: Icon, label, value, tone = "default" }: { icon: LucideIcon; label: string; value: string; tone?: "default" | "danger" | "success" }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-[#E4E4E7] bg-white p-4">
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-lg",
          tone === "danger" ? "bg-[#FDECEC] text-[#B42318]" : tone === "success" ? "bg-[#E7F6EC] text-[#12833B]" : "bg-[#E8F3FB] text-[#1980C0]",
        )}
      >
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-[#6b6b6b]">{label}</p>
        <p className={cn("truncate text-lg font-semibold tabular-nums", tone === "danger" ? "text-[#B42318]" : "text-[#1f1f1f]")}>{value}</p>
      </div>
    </div>
  );
}

const formatVolume = (value: string) => (Number(value) ? Number(value).toLocaleString("id-ID", { maximumFractionDigits: 3 }) : "-");

/** WBS & RAB satu proyek: pohon pekerjaan dan biaya per kategori CBS. */
export default function CostWbsPage() {
  const { id } = useParams<{ id: string }>();
  const trail = getBreadcrumbTrail(usePathname());
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const canView = hasPermission(user, "cost.planning.view");
  const canManage = hasPermission(user, "cost.planning.manage");
  const wbs = useCostWbs(id);
  const { remove, move } = useCostWbsMutations(id);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<WbsDialogState | null>(null);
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

  const visibleRows = useMemo(() => {
    const hiddenUnder: number[] = [];
    return rows.filter((row) => {
      while (hiddenUnder.length && hiddenUnder.at(-1)! >= row.level) hiddenUnder.pop();
      if (hiddenUnder.length) return false;
      if (collapsed.has(row.id)) hiddenUnder.push(row.level);
      return true;
    });
  }, [collapsed, rows]);

  if (!canView) return null;
  const notFound = isAxiosError(wbs.error) && wbs.error.response?.status === 404;
  const categories = data?.categories ?? [];
  const difference = Number(data?.summary.difference ?? 0);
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
        <PageHeader title="WBS & RAB" breadcrumbs={[...trail, data?.project.name ?? "Detail", "WBS & RAB"]} />
        <div className="space-y-4 p-4">
          <Link href={`/cost/projects/${id}`} className="inline-flex items-center gap-1.5 text-sm text-[#1980C0] hover:underline">
            <ArrowLeft className="size-4" />
            Kembali ke detail proyek
          </Link>

          {wbs.isLoading ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <Skeleton className="h-20 rounded-xl" />
                <Skeleton className="h-20 rounded-xl" />
                <Skeleton className="h-20 rounded-xl" />
              </div>
              <Skeleton className="h-72 rounded-xl" />
            </div>
          ) : wbs.isError || !data ? (
            <div className="rounded-xl border border-dashed border-[#E4E4E7] bg-white py-16 text-center text-sm text-[#6b6b6b]">
              {notFound ? "Proyek tidak ditemukan atau Anda tidak ditugaskan ke proyek ini." : errorMessage(wbs.error, "Gagal memuat WBS & RAB.")}
              {!notFound && (
                <button type="button" className="ml-1 cursor-pointer font-medium text-[#D64545] underline" onClick={() => wbs.refetch()}>
                  Coba lagi
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <SummaryCard icon={ListTree} label={`Total RAB (${data.summary.itemCount} pekerjaan)`} value={formatRupiah(Number(data.summary.totalRab))} />
                <SummaryCard icon={Wallet} label="Anggaran proyek" value={formatRupiah(Number(data.summary.budget))} />
                <SummaryCard
                  icon={Scale}
                  label={difference < 0 ? "Melebihi anggaran" : "Sisa anggaran"}
                  value={formatRupiah(Math.abs(difference))}
                  tone={difference < 0 ? "danger" : "success"}
                />
              </div>

              <section className="space-y-4 rounded-xl border border-[#E4E4E7] bg-white p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h1 className="text-base font-semibold text-[#1f1f1f]">{data.project.name}</h1>
                    <p className="text-sm text-[#6b6b6b]">
                      {categories.length
                        ? `Kategori CBS: ${categories.map((category) => `${category.name} (${COST_CATEGORY_TYPE_LABEL[category.costType]})`).join(", ")}`
                        : "Proyek belum memiliki kategori CBS."}
                    </p>
                  </div>
                  {canManage && (
                    <Button type="button" onClick={() => setDialog({ mode: "create", parent: null })} className="shrink-0 bg-[#1980C0] text-white hover:bg-[#166ea6]">
                      <Plus className="size-4" />
                      Tambah Pekerjaan Utama
                    </Button>
                  )}
                </div>

                {rows.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#E4E4E7] py-12 text-center text-sm text-[#6b6b6b]">
                    Belum ada pekerjaan.{" "}
                    {canManage &&
                      (categories.length
                        ? "Klik Tambah Pekerjaan Utama untuk mulai menyusun WBS."
                        : "Pilih kategori CBS di detail proyek terlebih dahulu, lalu susun WBS di sini.")}
                  </div>
                ) : (
                  <div className={cn("overflow-x-auto rounded-xl border border-[#E4E4E7]", (move.isPending || remove.isPending) && "opacity-70")}>
                    <Table className="min-w-[820px]">
                      <TableHeader>
                        <TableRow className="bg-[#F8FAFC]">
                          <TableHead className="w-20">Kode</TableHead>
                          <TableHead className="min-w-48">Uraian Pekerjaan</TableHead>
                          <TableHead className="text-right">Volume</TableHead>
                          <TableHead>Satuan</TableHead>
                          {categories.map((category) => (
                            <TableHead key={category.id} className="text-right whitespace-nowrap">
                              {category.name}
                              <span className="block text-[11px] font-normal text-[#6b6b6b]">{COST_CATEGORY_TYPE_LABEL[category.costType]}</span>
                            </TableHead>
                          ))}
                          <TableHead className="text-right">Total</TableHead>
                          {canManage && <TableHead className="text-right">Aksi</TableHead>}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {visibleRows.map((row) => {
                          const siblings = meta.siblings.get(row.parentId) ?? [];
                          const position = siblings.indexOf(row.id);
                          return (
                            <TableRow key={row.id} className={cn(!row.isLeaf && "bg-[#FAFBFC] font-semibold")}>
                              <TableCell className="text-[#475467] tabular-nums">{row.code}</TableCell>
                              <TableCell>
                                <div className="flex items-start gap-1" style={{ paddingLeft: (row.level - 1) * 20 }}>
                                  {row.isLeaf ? (
                                    <span className="w-5 shrink-0" />
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => toggle(row.id)}
                                      aria-label={collapsed.has(row.id) ? `Buka ${row.description}` : `Ciutkan ${row.description}`}
                                      className="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded text-[#475467] hover:bg-[#E4E4E7]"
                                    >
                                      {collapsed.has(row.id) ? <ChevronRight className="size-4" /> : <ChevronDown className="size-4" />}
                                    </button>
                                  )}
                                  <span className="break-words text-[#1f1f1f]">{row.description}</span>
                                </div>
                              </TableCell>
                              <TableCell className="text-right tabular-nums">{row.isLeaf ? formatVolume(row.volume) : ""}</TableCell>
                              <TableCell>{row.isLeaf ? row.unit || "-" : ""}</TableCell>
                              {categories.map((category) => {
                                const cost = row.costs.find((item) => item.categoryId === category.id);
                                return (
                                  <TableCell key={category.id} className="text-right whitespace-nowrap tabular-nums">
                                    {cost ? (
                                      <>
                                        {formatRupiah(Number(cost.total))}
                                        {category.costType === "PER_ITEM" && (
                                          <span className="block text-[11px] text-[#6b6b6b]">@ {formatRupiah(Number(cost.unitCost))}</span>
                                        )}
                                      </>
                                    ) : row.isLeaf ? (
                                      <span className="text-[#98A2B3]">-</span>
                                    ) : null}
                                  </TableCell>
                                );
                              })}
                              <TableCell className="text-right whitespace-nowrap tabular-nums">{formatRupiah(Number(row.total))}</TableCell>
                              {canManage && (
                                <TableCell>
                                  <div className="flex justify-end gap-0.5 font-normal">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon-sm"
                                      aria-label={`Tambah sub-pekerjaan ${row.code}`}
                                      title={row.level >= MAX_WBS_DEPTH ? `Maksimal ${MAX_WBS_DEPTH} tingkat` : "Tambah sub-pekerjaan"}
                                      disabled={row.level >= MAX_WBS_DEPTH}
                                      onClick={() => setDialog({ mode: "create", parent: row })}
                                    >
                                      <Plus className="size-4" />
                                    </Button>
                                    <Button type="button" variant="ghost" size="icon-sm" aria-label={`Ubah ${row.code}`} title="Ubah" onClick={() => setDialog({ mode: "edit", row })}>
                                      <Pencil className="size-4" />
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon-sm"
                                      aria-label={`Naikkan ${row.code}`}
                                      title="Naikkan"
                                      disabled={position <= 0 || move.isPending}
                                      onClick={() => move.mutate({ id: row.id, direction: "up" })}
                                    >
                                      <ArrowUp className="size-4" />
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon-sm"
                                      aria-label={`Turunkan ${row.code}`}
                                      title="Turunkan"
                                      disabled={position === siblings.length - 1 || move.isPending}
                                      onClick={() => move.mutate({ id: row.id, direction: "down" })}
                                    >
                                      <ArrowDown className="size-4" />
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon-sm"
                                      aria-label={`Hapus ${row.code}`}
                                      title="Hapus"
                                      className="text-[#D64545] hover:text-[#D64545]"
                                      onClick={() => setDeleting(row)}
                                    >
                                      <Trash2 className="size-4" />
                                    </Button>
                                  </div>
                                </TableCell>
                              )}
                            </TableRow>
                          );
                        })}
                      </TableBody>
                      <TableFooter>
                        <TableRow className="bg-[#F2F4F7] font-semibold">
                          <TableCell colSpan={4}>Total per kategori</TableCell>
                          {categories.map((category) => (
                            <TableCell key={category.id} className="text-right whitespace-nowrap tabular-nums">
                              {formatRupiah(Number(category.total))}
                            </TableCell>
                          ))}
                          <TableCell className="text-right whitespace-nowrap tabular-nums">{formatRupiah(Number(data.summary.totalRab))}</TableCell>
                          {canManage && <TableCell />}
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
