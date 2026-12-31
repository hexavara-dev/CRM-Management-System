"use client";

import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent, type DragMoveEvent } from "@dnd-kit/core";
import { isAxiosError } from "axios";
import {
  ChartNoAxesCombined,
  ChevronDown,
  ChevronRight,
  FileText,
  Folder,
  FolderOpen,
  TriangleAlert,
  GripVertical,
  LayoutGrid,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  ReceiptText,
  Search,
  Trash2,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useParams, usePathname, useRouter } from "next/navigation";
import { Fragment, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { PageHeader } from "@/components/PageHeader";
import { getBreadcrumbTrail } from "@/components/PageHeading";
import { AppSidebar } from "@/components/Sidebar";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Input } from "@/components/ui/input";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { ExpandCollapseToggle } from "@/components/ui/expand-collapse-toggle";
import { HighlightText } from "@/components/ui/highlight-text";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { MAX_WBS_DEPTH, type CostWbsInput, type CostWbsRow, useCostWbs, useCostWbsMutations } from "@/hooks/use-cost-wbs";
import { errorMessage } from "@/hooks/use-projects";
import { formatRupiah } from "@/lib/helper";
import { hasPermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { EditableText, formatPrice, formatVolume, PriceCell, TruncateTip, VolumeCell } from "./components/wbs-inline";
import { DragHandle, dropHintClass, dropModeOf, DropBox, DropTableRow, ROOT_DROP_ID, type DropHint } from "./components/wbs-dnd";

function SummaryCard({
  icon: Icon,
  label,
  value,
  hint,
  tone = "default",
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  /** Satu baris keterangan; diisi di semua kartu agar tingginya seragam. */
  hint: string;
  tone?: "default" | "danger";
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-neutral-border bg-white p-3 2xl:p-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-surface text-primary">
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <TruncateTip text={label} className="text-sm text-ink-secondary" />
        <TruncateTip text={value} className={cn("text-sm font-bold tabular-nums 2xl:text-base", tone === "danger" ? "text-danger" : "text-ink")} />
        <TruncateTip text={hint} className={cn("text-xs", tone === "danger" ? "text-danger" : "text-ink-muted")} />
      </div>
    </div>
  );
}

const formatPercent = (value: number) => `${value.toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`;

/** Aksi pekerjaan: hanya Hapus; edit langsung di sel, pindah/urutkan lewat drag & drop. */
function DeleteButton({ row, disabled, onDelete }: { row: CostWbsRow; disabled: boolean; onDelete: () => void }) {
  return (
    <Button type="button" variant="ghost" size="icon-sm" aria-label={`Hapus ${row.description}`} disabled={disabled} onClick={onDelete} className="text-ink-secondary hover:bg-danger-bg hover:text-danger">
      <Trash2 className="size-4" />
    </Button>
  );
}

/** WBS & RAB proyek: daftar parent di kiri, rincian child parent terpilih di kanan. */
export default function CostWbsPage() {
  const { id } = useParams<{ id: string }>();
  const trail = getBreadcrumbTrail(usePathname());
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const canView = hasPermission(user, "cost.planning.view");
  const canManage = hasPermission(user, "cost.planning.manage");
  const wbs = useCostWbs(id);
  const { save, remove, place } = useCostWbsMutations(id);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  /** Parent di panel kiri yang sub-parent-nya disembunyikan. */
  const [navCollapsed, setNavCollapsed] = useState<Set<string>>(new Set());
  /** Panel daftar parent bisa disembunyikan agar rincian memakai lebar penuh. */
  const [panelOpen, setPanelOpen] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** Baris draf untuk pekerjaan baru: induknya (null = parent baru). */
  const [draft, setDraft] = useState<{ parentId: string | null; key: number } | null>(null);
  // Parent yang baris "Baru"-nya baru saja dipakai: input tetap terbuka untuk child berikutnya, tapi tidak saat halaman dibuka.
  const [quickFor, setQuickFor] = useState<string | null>(null);
  /** Leaf berisi biaya yang akan diberi sub: konfirmasi dulu karena biayanya terhapus. */
  const [confirmParent, setConfirmParent] = useState<CostWbsRow | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropHint, setDropHint] = useState<DropHint>(null);
  /** Drop ke leaf berisi biaya: konfirmasi dulu karena biayanya terhapus. */
  const [pendingDrop, setPendingDrop] = useState<{ row: CostWbsRow; parentId: string | null; index: number; target: CostWbsRow } | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor));
  const [deleting, setDeleting] = useState<CostWbsRow | null>(null);

  useEffect(() => {
    if (!isLoading && user && !canView) router.replace(`/cost/projects/${id}`);
  }, [canView, id, isLoading, router, user]);

  const data = wbs.data;
  const rows = useMemo(() => data?.items ?? [], [data]);

  // Saudara (untuk naik/turun), jumlah turunan (pesan hapus), dan turunan per parent (tabel child).
  const meta = useMemo(() => {
    const siblings = new Map<string | null, string[]>();
    for (const row of rows) siblings.set(row.parentId, [...(siblings.get(row.parentId) ?? []), row.id]);
    const descendants = new Map<string, CostWbsRow[]>();
    rows.forEach((row, index) => {
      const list: CostWbsRow[] = [];
      for (let next = index + 1; next < rows.length && rows[next]!.level > row.level; next++) list.push(rows[next]!);
      descendants.set(row.id, list);
    });
    return { siblings, descendants };
  }, [rows]);

  const query = search.trim().toLowerCase();
  // Saat mencari: baris yang cocok beserta seluruh induknya.
  const matches = useMemo(() => {
    if (!query) return null;
    const byId = new Map(rows.map((row) => [row.id, row]));
    const keep = new Set<string>();
    for (const row of rows) {
      if (!`${row.code} ${row.description}`.toLowerCase().includes(query)) continue;
      for (let current: CostWbsRow | undefined = row; current && !keep.has(current.id); current = current.parentId ? byId.get(current.parentId) : undefined) {
        keep.add(current.id);
      }
    }
    return keep;
  }, [query, rows]);

  // Panel kiri: pohon semua parent & sub-parent (plus pekerjaan level 1 meski belum punya sub).
  const byCode = new Map(rows.map((row) => [row.id, row]));
  const navRows = rows.filter((row) => (row.level === 1 || !row.isLeaf) && (!matches || matches.has(row.id)));
  const navBranch = new Set(navRows.filter((row) => row.parentId).map((row) => row.parentId as string));
  const navHidden: number[] = [];
  const parents = navRows.filter((row) => {
    if (matches) return true;
    while (navHidden.length && navHidden.at(-1)! >= row.level) navHidden.pop();
    if (navHidden.length) return false;
    if (navCollapsed.has(row.id)) navHidden.push(row.level);
    return true;
  });
  const selected = navRows.find((row) => row.id === selectedId) ?? parents[0];
  const toggleNav = (rowId: string) =>
    setNavCollapsed((current) => {
      const next = new Set(current);
      if (!next.delete(rowId)) next.add(rowId);
      return next;
    });
  // Induk pekerjaan terpilih, dari level 1 sampai induk langsungnya (untuk breadcrumb di judul).
  const ancestors: CostWbsRow[] = [];
  for (let parent = byCode.get(selected?.parentId ?? ""); parent; parent = byCode.get(parent.parentId ?? "")) ancestors.unshift(parent);
  const children = useMemo(() => {
    if (!selected) return [];
    const list = meta.descendants.get(selected.id) ?? [];
    if (matches) return list.filter((row) => matches.has(row.id));
    const hiddenUnder: number[] = [];
    return list.filter((row) => {
      while (hiddenUnder.length && hiddenUnder.at(-1)! >= row.level) hiddenUnder.pop();
      if (hiddenUnder.length) return false;
      if (collapsed.has(row.id)) hiddenUnder.push(row.level);
      return true;
    });
  }, [collapsed, matches, meta, selected]);

  if (!canView) return null;
  const notFound = isAxiosError(wbs.error) && wbs.error.response?.status === 404;
  const categories = data?.categories ?? [];
  const totalRab = Number(data?.summary.totalRab ?? 0);
  const budget = Number(data?.summary.budget ?? 0);
  const difference = Number(data?.summary.difference ?? 0);
  const parentCount = rows.filter((row) => row.level === 1).length;
  const isRab = data?.project.budgetType === "RAB";
  const budgetLabel = data?.project.budgetType ?? "Anggaran";
  const marginPercent = Number(data?.project.marginPercent ?? 0);
  const costLimit = Number(data?.summary.costLimit ?? 0);
  const realization = data?.summary.realization == null ? null : Number(data.summary.realization);
  const overLimit = realization !== null && totalRab > 0 && realization > costLimit;
  const busy = place.isPending || remove.isPending || save.isPending;
  const editable = canManage && !busy;
  const update = (row: CostWbsRow, patch: Partial<CostWbsInput>) => save.mutateAsync({ id: row.id, ...patch });
  const openDraft = (parentId: string | null) => {
    if (parentId) setCollapsed((current) => { const next = new Set(current); next.delete(parentId); return next; });
    setSearch("");
    // key baru: input draf selalu dipasang ulang dalam mode edit dan langsung fokus.
    setDraft({ parentId, key: Date.now() });
  };
  const requestChild = (row: CostWbsRow) => {
    if (row.isLeaf && (Number(row.total) > 0 || Number(row.volume) > 0)) setConfirmParent(row);
    else openDraft(row.id);
  };
  /** Pindah pekerjaan terpilih; draf sub yang belum disimpan di pekerjaan lama ikut ditutup. */
  const select = (rowId: string | null) => {
    setSelectedId(rowId);
    // Pastikan induknya terbentang agar pekerjaan terpilih terlihat di panel kiri.
    const byId = new Map(rows.map((row) => [row.id, row]));
    const opened: string[] = [];
    for (let parent = byId.get(byId.get(rowId ?? "")?.parentId ?? ""); parent; parent = byId.get(parent.parentId ?? "")) opened.push(parent.id);
    if (opened.length) setNavCollapsed((current) => new Set([...current].filter((id) => !opened.includes(id))));
    setDraft((current) => (current?.parentId ? null : current));
  };
  const createDraft = async (target: typeof draft, description: string) => {
    // Tanpa draf (target null), baris "Baru" di bawah tabel child langsung menambah child ke parent terpilih.
    const parentId = target ? target.parentId : (selected?.id ?? null);
    const before = new Set(rows.map((row) => row.id));
    const tree = await save.mutateAsync({ parentId, description });
    if (target) setDraft(null);
    else setQuickFor(parentId);
    // Parent baru langsung dipilih agar child-nya bisa segera ditambahkan.
    if (!parentId) setSelectedId(tree.items.find((row) => row.level === 1 && !before.has(row.id))?.id ?? null);
  };
  const draftInput = (target: typeof draft, className?: string) => (
    <EditableText key={target?.key ?? `quick-${selected?.id}-${children.length}`} value="" editable autoEdit={!!target || (!!selected && quickFor === selected.id)} placeholder="Nama pekerjaan · Enter simpan, Esc batal" onSave={(description) => createDraft(target, description)} onCancel={() => (target ? setDraft(null) : setQuickFor(null))} inputClassName={className} />
  );
  // Baris draf di tabel child: tepat setelah sub-pekerjaan terakhir induknya.
  const selectedBranch = selected ? new Set([selected.id, ...(meta.descendants.get(selected.id) ?? []).map((row) => row.id)]) : new Set<string>();
  const draftHere = !!draft?.parentId && selectedBranch.has(draft.parentId);
  const draftIndex = (() => {
    if (!draftHere || draft?.parentId === selected?.id) return children.length;
    const at = children.findIndex((row) => row.id === draft?.parentId);
    let next = at + 1;
    while (next < children.length && children[next]!.level > children[at]!.level) next++;
    return next;
  })();
  const draftParent = draftHere ? byCode.get(draft?.parentId ?? "") : selected;
  const draftLevel = (draftParent?.level ?? 1) + 1;
  // Nomor yang akan didapat pekerjaan baru: setelah sub terakhir induknya (sama dengan penomoran backend).
  const nextCode = (parent: CostWbsRow | undefined) => {
    const position = rows.filter((row) => row.parentId === (parent?.id ?? null)).length + 1;
    return parent ? `${parent.code}.${position}` : String(position);
  };
  const draftRow = (
    <TableRow key="draft" className="bg-primary-surface/40">
      <TableCell className="pl-6!">
        <div className="flex items-center gap-1.5 text-ink-muted" style={{ paddingLeft: (draftLevel - (selected?.level ?? 1) - 1) * 10 }}>
          <FileText className="size-4 shrink-0" /> <span className="whitespace-nowrap tabular-nums">{nextCode(draftParent)}</span>
        </div>
      </TableCell>
      <TableCell colSpan={canManage ? 6 : 5}>{draftInput(draftHere ? draft : null, "max-w-md")}</TableCell>
    </TableRow>
  );
  const weight = (row: CostWbsRow) => (totalRab > 0 ? formatPercent((Number(row.total) / totalRab) * 100) : "-");
  const toggle = (rowId: string) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(rowId)) next.delete(rowId);
      else next.add(rowId);
      return next;
    });
  const deleteButton = (row: CostWbsRow) => <DeleteButton row={row} disabled={busy} onDelete={() => setDeleting(row)} />;

  // Drag & drop: hitung tujuan (induk + urutan) dari baris/kartu tempat jatuh.
  const byId = new Map(rows.map((row) => [row.id, row]));
  const hintOf = (event: Pick<DragMoveEvent, "active" | "over">): DropHint => {
    const dragged = String(event.active.id);
    const overId = event.over ? String(event.over.id) : null;
    if (!overId) return null;
    if (overId === ROOT_DROP_ID) return byId.get(dragged)?.parentId ? { targetId: ROOT_DROP_ID, mode: "into" } : null;
    const target = byId.get(overId);
    if (!target || target.id === dragged || (meta.descendants.get(dragged) ?? []).some((row) => row.id === target.id)) return null;
    const mode = dropModeOf(event);
    if (!mode || (mode === "into" && target.level >= MAX_WBS_DEPTH)) return mode === "into" ? null : mode && { targetId: target.id, mode };
    return { targetId: target.id, mode };
  };
  const drop = (dragged: CostWbsRow, hint: NonNullable<DropHint>) => {
    let parentId: string | null;
    let index: number;
    if (hint.targetId === ROOT_DROP_ID) {
      parentId = null;
      index = rows.filter((row) => row.level === 1).length;
    } else {
      const target = byId.get(hint.targetId)!;
      if (hint.mode === "into") {
        parentId = target.id;
        index = (meta.siblings.get(target.id) ?? []).filter((id) => id !== dragged.id).length;
      } else {
        parentId = target.parentId;
        const siblings = (meta.siblings.get(parentId) ?? []).filter((id) => id !== dragged.id);
        index = siblings.indexOf(target.id) + (hint.mode === "after" ? 1 : 0);
      }
    }
    const current = (meta.siblings.get(dragged.parentId) ?? []).indexOf(dragged.id);
    if (parentId === dragged.parentId && index === current) return;
    const target = parentId ? byId.get(parentId) : undefined;
    if (target && parentId !== dragged.parentId && target.isLeaf && (Number(target.total) > 0 || Number(target.volume) > 0)) {
      setPendingDrop({ row: dragged, parentId, index, target });
      return;
    }
    place.mutate({ id: dragged.id, parentId, index });
  };
  const onDragEnd = (event: DragEndEvent) => {
    const dragged = byId.get(String(event.active.id));
    const hint = hintOf(event);
    setDragId(null);
    setDropHint(null);
    if (dragged && hint) drop(dragged, hint);
  };
  const draggable = canManage && !busy && !query && !draft;
  const addButton = (row: CostWbsRow) =>
    canManage && (
      <Tooltip>
        <TooltipTrigger asChild>
          <span>
            <button
              type="button"
              aria-label={`Tambah sub ${row.description}`}
              disabled={busy || row.level >= MAX_WBS_DEPTH}
              onClick={() => requestChild(row)}
              className="flex h-6 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary-surface text-primary hover:bg-primary hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="size-4" />
            </button>
          </span>
        </TooltipTrigger>
        <TooltipContent>{row.level >= MAX_WBS_DEPTH ? `Maks. ${MAX_WBS_DEPTH} tingkat` : "Tambah sub pekerjaan"}</TooltipContent>
      </Tooltip>
    );

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <PageHeader title={`WBS & ${budgetLabel}`} breadcrumbs={[...trail, data?.project.name ?? "Detail", `WBS & ${budgetLabel}`]} />
        <div className="space-y-4 p-4">
          <div className="flex items-start gap-3">
            <ChartNoAxesCombined className="mt-1 size-8 shrink-0 text-primary" />
            <div>
              <h1 className="text-xl font-bold text-ink">
                Work Breakdown Structure (WBS) & {!data ? "Rencana Anggaran" : isRab ? "Rencana Anggaran Biaya (RAB)" : "Rencana Anggaran Pelaksanaan (RAP)"}
              </h1>
              <p className="text-sm text-ink-secondary">Manage project structure, work items & Anggaran Biaya</p>
            </div>
          </div>

          {wbs.isLoading ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                {Array.from({ length: 5 }, (_, index) => (
                  <Skeleton key={index} className="h-24 rounded-xl" />
                ))}
              </div>
              <Skeleton className="h-96 rounded-xl" />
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
                <SummaryCard icon={Folder} label="Parent Items" value={String(parentCount)} hint={`${data.summary.itemCount - parentCount} sub item`} />
                <SummaryCard icon={LayoutGrid} label="Total Work Items" value={String(data.summary.leafCount)} hint="Item terdalam" />
                <SummaryCard icon={Wallet} label="Total Budget" value={formatRupiah(budget)} hint="Anggaran proyek" />
                <SummaryCard
                  icon={ChartNoAxesCombined}
                  label={isRab ? `Total RAB · Margin ${formatPercent(marginPercent)}` : `Total ${budgetLabel}`}
                  value={formatPrice(totalRab)}
                  hint={isRab ? `Batas ${formatRupiah(costLimit)}` : "Batas biaya aktual"}
                />
                <SummaryCard
                  icon={ReceiptText}
                  label="Selisih"
                  value={formatRupiah(Math.abs(difference))}
                  tone={difference < 0 ? "danger" : "default"}
                  hint={
                    difference < 0
                      ? `${budgetLabel} melebihi budget`
                      : budget > 0
                        ? `${budgetLabel} ${formatPercent((totalRab / budget) * 100)} dari budget`
                        : "Budget proyek belum diisi"
                  }
                />
              </div>

              {overLimit && realization !== null && (
                <div role="alert" className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger-bg px-4 py-3 text-sm text-danger">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                  <p>
                    Biaya aktual {formatRupiah(realization)} sudah melebihi batas biaya {formatRupiah(costLimit)}
                    {isRab ? ` (${budgetLabel} setelah margin ${formatPercent(marginPercent)})` : ` (total ${budgetLabel})`} sebesar{" "}
                    <span className="font-semibold">{formatRupiah(realization - costLimit)}</span>.
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between gap-3">
                <div className="relative w-full max-w-sm">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-subtle" />
                  <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search" aria-label="Cari pekerjaan" className="h-10 bg-white pl-9" />
                </div>
                <ExpandCollapseToggle className="shrink-0" disabled={!!query} onChange={(all) => {
                    setCollapsed(all ? new Set(rows.filter((row) => !row.isLeaf).map((row) => row.id)) : new Set());
                    setNavCollapsed(all ? new Set(navBranch) : new Set());
                  }} />
              </div>

              <DndContext
                sensors={sensors}
                onDragStart={(event) => setDragId(String(event.active.id))}
                onDragMove={(event) => setDropHint(hintOf(event))}
                onDragOver={(event) => setDropHint(hintOf(event))}
                onDragEnd={onDragEnd}
                onDragCancel={() => {
                  setDragId(null);
                  setDropHint(null);
                }}
              >
              <div className={cn("grid gap-4 rounded-2xl border border-neutral-border bg-neutral-surface p-4", panelOpen ? "lg:grid-cols-[minmax(0,260px)_1fr]" : "lg:grid-cols-1", busy && "opacity-70")}>
                {/* Tinggi panel kiri mengikuti panel kanan (desktop); daftar parent di-scroll di dalamnya. */}
                {panelOpen && (
                <div className="relative min-h-[420px] lg:min-h-[600px]">
                <aside className="flex h-full flex-col rounded-xl border border-neutral-border bg-white p-3 lg:absolute lg:inset-0">
                  <div className="flex items-center justify-between gap-2 border-b border-neutral-border pb-3">
                    <h2 className="font-bold text-ink">Parent pekerjaan</h2>
                    <div className="flex items-center gap-1">
                      {canManage && (
                        <Button type="button" variant="outline" size="sm" className="text-primary" disabled={busy || !!draft} onClick={() => openDraft(null)}>
                          <Plus className="size-4" /> Parent
                        </Button>
                      )}
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button type="button" variant="ghost" size="icon" className="size-8 text-ink-secondary" onClick={() => setPanelOpen(false)} aria-label="Sembunyikan panel parent">
                            <PanelLeftClose className="size-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Sembunyikan panel parent</TooltipContent>
                      </Tooltip>
                    </div>
                  </div>
                  <div className="scrollbar-styled -mr-2 mt-3 min-h-0 flex-1 space-y-2 overflow-y-auto pr-2">
                    {parents.length === 0 && draft?.parentId !== null ? (
                      <p className="py-10 text-center text-sm text-ink-muted">
                        {query ? "Tidak ada pekerjaan yang cocok." : canManage ? "Belum ada pekerjaan. Klik + Parent untuk mulai menyusun WBS." : "Belum ada pekerjaan."}
                      </p>
                    ) : (
                      parents.map((row) => {
                        const active = row.id === selected?.id;
                        const hasSub = navBranch.has(row.id);
                        const isOpen = !!query || !navCollapsed.has(row.id);
                        return (
                          <DropBox
                            key={row.id}
                            dropId={row.id}
                            disabled={!draggable}
                            role="button"
                            tabIndex={0}
                            onClick={() => select(row.id)}
                            onKeyDown={(event) => (event.key === "Enter" || event.key === " ") && select(row.id)}
                            aria-current={active ? "true" : undefined}
                            className={cn(
                              "group relative flex cursor-pointer items-center gap-2 rounded-lg border py-2.5 pr-2 pl-5 text-left transition-colors",
                              active ? "border-primary/40 bg-primary-surface text-primary" : "border-neutral-border text-ink hover:bg-neutral-surface",
                              dragId === row.id && "opacity-40",
                              dropHintClass(dropHint, row.id),
                            )}
                            style={{ marginLeft: (row.level - 1) * 16 }}
                          >
                            <span className="absolute top-1/2 left-0 -translate-y-1/2">
                              <DragHandle id={row.id} label={row.description} disabled={!draggable} />
                            </span>
                            <Folder className="size-4 shrink-0" />
                            <span className={cn("shrink-0 text-sm tabular-nums", active ? "text-primary" : "text-ink-secondary")}>
                              <HighlightText text={row.code} query={query} />
                            </span>
                            <span className="min-w-0 flex-1">
                              <TruncateTip text={row.description} highlight={query} className="text-sm font-medium" />
                            </span>
                            {hasSub && (
                              <button
                                type="button"
                                className="shrink-0 cursor-pointer rounded p-0.5 text-ink-muted hover:bg-neutral-surface hover:text-ink disabled:cursor-default"
                                disabled={!!query}
                                aria-label={isOpen ? "Ciutkan sub-parent" : "Bentangkan sub-parent"}
                                aria-expanded={isOpen}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  toggleNav(row.id);
                                }}
                                onKeyDown={(event) => event.stopPropagation()}
                              >
                                {isOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                              </button>
                            )}
                          </DropBox>
                        );
                      })
                    )}
                    {draft?.parentId === null && (
                      <div className="flex items-center gap-2 rounded-lg border border-primary/40 p-2">
                        <span className="shrink-0 pl-1 text-sm text-ink-secondary tabular-nums">{nextCode(undefined)}</span>
                        <div className="min-w-0 flex-1">{draftInput(draft)}</div>
                      </div>
                    )}
                    {dragId && byId.get(dragId)?.parentId && (
                      <DropBox dropId={ROOT_DROP_ID} className="rounded-lg border-2 border-dashed border-neutral-border px-3 py-4 text-center text-sm text-ink-muted">
                        Lepas di sini untuk menjadikan Parent
                      </DropBox>
                    )}
                  </div>
                </aside>
                </div>
                )}

                <section className="relative min-w-0 rounded-xl border border-neutral-border bg-white">
                  {!panelOpen && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button type="button" variant="outline" size="icon" className="absolute top-5 left-0 z-10 size-7 -translate-x-1/2 rounded-full bg-white text-ink-secondary shadow-sm hover:text-primary" onClick={() => setPanelOpen(true)} aria-label="Tampilkan panel parent">
                          <PanelLeftOpen className="size-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Tampilkan panel parent</TooltipContent>
                    </Tooltip>
                  )}
                  {!selected ? (
                    <div className="flex h-full min-h-[420px] items-center justify-center p-6 text-center text-sm text-ink-muted">Pilih parent pekerjaan untuk melihat rinciannya.</div>
                  ) : (
                    <>
                      <div className={cn("flex flex-col gap-3 border-b border-neutral-border p-5 sm:flex-row sm:items-start sm:justify-between", !panelOpen && "pl-8")}>
                        <div className="min-w-0">
                          {ancestors.length > 0 ? (
                            <Breadcrumb aria-label="Induk pekerjaan">
                              <BreadcrumbList className="gap-1.5 text-xs">
                                {ancestors.map((row) => (
                                  <Fragment key={row.id}>
                                    <BreadcrumbItem className="min-w-0">
                                      <BreadcrumbLink asChild>
                                        <button type="button" title={row.description} className="max-w-64 cursor-pointer truncate text-ink-secondary hover:text-primary" onClick={() => select(row.id)}>
                                          <span className="tabular-nums">{row.code}</span> {row.description}
                                        </button>
                                      </BreadcrumbLink>
                                    </BreadcrumbItem>
                                    <BreadcrumbSeparator />
                                  </Fragment>
                                ))}
                                <BreadcrumbItem>
                                  <BreadcrumbPage className="font-medium text-ink tabular-nums">{selected.code}</BreadcrumbPage>
                                </BreadcrumbItem>
                              </BreadcrumbList>
                            </Breadcrumb>
                          ) : (
                            <p className="text-xs font-semibold tracking-wide text-ink-secondary uppercase">{selected.isLeaf ? "Item pekerjaan" : "Parent terpilih"}</p>
                          )}
                          <div className="mt-2 flex items-center gap-3">
                            <span className="rounded-md bg-primary-surface px-2 py-1 text-sm font-medium text-primary tabular-nums">{selected.code}</span>
                            <h2 className="min-w-0 text-xl font-bold text-ink">
                              <EditableText value={selected.description} editable={editable} onSave={(description) => update(selected, { description })} inputClassName="h-9 text-lg font-bold" />
                            </h2>
                          </div>
                          <p className="mt-2 text-sm text-ink-secondary">
                            Total biaya <span className="ml-1 text-base font-semibold text-ink tabular-nums">{formatPrice(Number(selected.total))}</span>
                          </p>
                          {selected.isLeaf && (
                            <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
                              <span className="flex items-center gap-2 text-ink-secondary">
                                Volume <VolumeCell row={selected} editable={editable} onSave={(patch) => update(selected, patch)} />
                              </span>
                              <span className="flex items-center gap-2 text-ink-secondary">
                                Harga satuan <PriceCell row={selected} categories={categories} editable={editable} onSave={(costs) => update(selected, { costs })} />
                              </span>
                            </div>
                          )}
                        </div>
                        {canManage && (
                          <div className="flex shrink-0 items-center gap-1">
                            {addButton(selected)}
                            {deleteButton(selected)}
                          </div>
                        )}
                      </div>

                      <div className="p-5">
                        {selected.isLeaf && !draftHere && !query ? (
                          // Item terdalam: tidak ada child; tawarkan pemecahan menjadi sub-pekerjaan bila perlu.
                          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-neutral-border bg-neutral-surface/60 px-6 py-10 text-center">
                            <span className="flex size-11 items-center justify-center rounded-full bg-primary-surface text-primary">
                              <FileText className="size-5" />
                            </span>
                            <div className="space-y-1">
                              <p className="font-semibold text-ink">Item pekerjaan terdalam</p>
                              <p className="max-w-md text-sm text-ink-secondary">
                                Volume dan harga satuan diisi langsung di atas.
                              </p>
                            </div>
                            {canManage && (
                              <Button type="button" variant="outline" size="sm" className="text-primary" onClick={() => requestChild(selected)}>
                                <Plus className="size-4" /> Pecah jadi sub-pekerjaan
                              </Button>
                            )}
                          </div>
                        ) : (
                        <>
                        <div className="mb-3 flex items-center gap-3">
                          <h3 className="text-base font-bold text-ink">Child pekerjaan</h3>
                          <span className="rounded-md bg-primary-surface px-2 py-0.5 text-sm font-medium text-primary">{(meta.descendants.get(selected.id) ?? []).length} item</span>
                        </div>
                        {children.length === 0 && !draftHere ? (
                          <div className="rounded-xl border border-dashed border-neutral-border py-12 text-center text-sm text-ink-muted">
                            {query
                              ? "Tidak ada child yang cocok."
                              : selected.isLeaf
                                ? `Parent ini belum punya child (volume ${formatVolume(selected)}). Volume dan harga diisi langsung di atas.`
                                : "Belum ada child pekerjaan."}
                            {canManage && !query && (
                              <div className="mt-3">
                                <Button type="button" size="sm" onClick={() => requestChild(selected)}>
                                  <Plus className="size-4" /> Tambah Child
                                </Button>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="overflow-x-auto rounded-xl border border-neutral-border">
                            {/* Lebar kolom tetap; sisa ruang untuk Work Item yang dipotong "..." sehingga tabel tidak perlu digeser */}
                            <Table className="min-w-[760px] text-sm [&_td]:px-2 [&_th]:px-2">
                              <TableHeader>
                                <TableRow className="bg-neutral-surface whitespace-nowrap">
                                  <TableHead className="w-[152px] pl-6!">No.</TableHead>
                                  <TableHead className="w-full">Work Item</TableHead>
                                  <TableHead className="w-px whitespace-nowrap">Bobot</TableHead>
                                  <TableHead className="w-px whitespace-nowrap">Volume</TableHead>
                                  <TableHead className="w-px whitespace-nowrap">Harga satuan</TableHead>
                                  <TableHead className="w-px whitespace-nowrap">Total biaya</TableHead>
                                  {canManage && <TableHead className="w-12"><span className="sr-only">Aksi</span></TableHead>}
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {children.flatMap((row, index) => {
                                  const element = (() => {
                                  const isCollapsed = !query && collapsed.has(row.id);
                                  const FolderIcon = isCollapsed ? Folder : FolderOpen;
                                  return (
                                    <DropTableRow
                                      key={row.id}
                                      dropId={row.id}
                                      disabled={!draggable}
                                      className={cn("group", dragId === row.id && "opacity-40", dropHintClass(dropHint, row.id))}
                                    >
                                      <TableCell className="relative pl-6!">
                                        <span className="absolute top-1/2 left-0.5 -translate-y-1/2">
                                          <DragHandle id={row.id} label={row.description} disabled={!draggable} />
                                        </span>
                                        <div className="flex items-center gap-1.5 text-ink-secondary tabular-nums" style={{ paddingLeft: (row.level - (selected?.level ?? 1) - 1) * 10 }}>
                                          {row.isLeaf ? null : (
                                            <button
                                              type="button"
                                              onClick={() => toggle(row.id)}
                                              disabled={!!query}
                                              aria-label={isCollapsed ? `Buka ${row.description}` : `Ciutkan ${row.description}`}
                                              className="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded hover:bg-neutral-border disabled:cursor-default"
                                            >
                                              {isCollapsed ? <ChevronRight className="size-4" /> : <ChevronDown className="size-4" />}
                                            </button>
                                          )}
                                          {row.isLeaf ? <FileText className="size-4 shrink-0" /> : <FolderIcon className="size-4 shrink-0 text-primary" />}
                                          <HighlightText text={row.code} query={query} />
                                        </div>
                                      </TableCell>
                                      <TableCell className="max-w-0">
                                        <div className="flex items-center gap-2" style={{ paddingLeft: (row.level - (selected?.level ?? 1) - 1) * 8 }}>
                                          <EditableText truncate highlight={query} value={row.description} editable={editable} onSave={(description) => update(row, { description })} className={cn("text-ink", !row.isLeaf && "font-semibold")} />
                                          {addButton(row)}
                                        </div>
                                      </TableCell>
                                      <TableCell className="whitespace-nowrap tabular-nums">{weight(row)}</TableCell>
                                      <TableCell className="whitespace-nowrap tabular-nums">{row.isLeaf && <VolumeCell row={row} editable={editable} onSave={(patch) => update(row, patch)} />}</TableCell>
                                      <TableCell className="whitespace-nowrap tabular-nums">
                                        {row.isLeaf && <PriceCell row={row} categories={categories} editable={editable} onSave={(costs) => update(row, { costs })} />}
                                      </TableCell>
                                      <TableCell className="tabular-nums">
                                        <TruncateTip text={formatPrice(Number(row.total))} />
                                      </TableCell>
                                      {canManage && (
                                        <TableCell>
                                          {deleteButton(row)}
                                        </TableCell>
                                      )}
                                    </DropTableRow>
                                  );
                                  })();
                                  return canManage && index === draftIndex - 1 ? [element, draftRow] : [element];
                                })}
                                {draftHere && draftIndex === 0 && draftRow}
                              </TableBody>
                            </Table>
                          </div>
                        )}
                        </>
                        )}
                      </div>
                    </>
                  )}
                </section>
              </div>
              <DragOverlay>
                {dragId && (
                  <div className="flex items-center gap-2 rounded-lg border border-primary bg-white px-3 py-2 text-sm font-medium text-ink shadow-lg">
                    <GripVertical className="size-4 text-ink-muted" />
                    {byId.get(dragId)?.code} {byId.get(dragId)?.description}
                  </div>
                )}
              </DragOverlay>
              </DndContext>
            </>
          )}
        </div>

        <ConfirmModal
          isOpen={!!confirmParent}
          onClose={() => setConfirmParent(null)}
          onConfirm={() => {
            const parentId = confirmParent?.id;
            setConfirmParent(null);
            // Dibuka setelah dialog selesai menutup; dialog mengembalikan fokus ke tombol + dan akan merebut fokus input draf.
            if (parentId) window.setTimeout(() => openDraft(parentId), 250);
          }}
          title="Jadikan Pekerjaan Induk"
          description={confirmParent ? `"${confirmParent.description}" akan menjadi pekerjaan induk. Volume, harga (${formatRupiah(Number(confirmParent.total))}), dan jadwalnya akan dihapus saat sub-pekerjaan disimpan.` : ""}
          confirmLabel="Lanjutkan"
        />
        <ConfirmModal
          isOpen={!!pendingDrop}
          onClose={() => setPendingDrop(null)}
          onConfirm={() => {
            if (pendingDrop) place.mutate({ id: pendingDrop.row.id, parentId: pendingDrop.parentId, index: pendingDrop.index });
            setPendingDrop(null);
          }}
          title="Jadikan Pekerjaan Induk"
          description={pendingDrop ? `"${pendingDrop.target.description}" akan menjadi induk "${pendingDrop.row.description}". Volume, harga (${formatRupiah(Number(pendingDrop.target.total))}), dan jadwalnya akan dihapus.` : ""}
          confirmLabel="Pindahkan"
        />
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
                  meta.descendants.get(deleting.id)?.length ? ` beserta ${meta.descendants.get(deleting.id)?.length} sub-pekerjaannya` : ""
                }? Biaya ${budgetLabel} di dalamnya ikut terhapus.`
              : ""
          }
          confirmLabel="Hapus"
          loading={remove.isPending}
        />
      </SidebarInset>
    </SidebarProvider>
  );
}
