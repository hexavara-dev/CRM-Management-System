"use client";

import { ArchiveTable, categoryStyle } from "./archive-table";
import { MobileRecordList } from "@/components/crm/mobile-record-list";
import { Card } from "@/components/ui/card";
import type { LucideIcon } from "lucide-react";
import { CategoryDialog } from "./category-dialog";
import { KpiCard } from "@/components/ui/kpi-card";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { AppSidebar } from "@/components/Sidebar";
import { Badge } from "@/components/ui/badge";
import { Breadcrumb, BreadcrumbItem, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Input } from "@/components/ui/input";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { type ArchiveCategory, type ArchiveCategorySummary, useLeadArchive } from "@/hooks/use-lead-archive";
import { useActiveLeadSources } from "@/hooks/use-lead-sources";
import { useAllProjects } from "@/hooks/use-projects";
import { useUsers } from "@/hooks/use-users";
import { Archive, BellOff, CircleAlert, Handshake, Pencil, RotateCcw, Search, Trash2, UserX } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

/** Ikon kartu ringkasan untuk kategori bawaan; kategori buatan user memakai ikon arsip. */
const CATEGORY_ICONS: Record<string, LucideIcon> = { NOT_RESPOND: BellOff, INVALID: CircleAlert, NOT_QUALIFIED: UserX, DEAL_LOST: Handshake };

function CategoryKpi({ category }: { category: ArchiveCategorySummary }) {
  const Icon = (category.code && CATEGORY_ICONS[category.code]) || Archive;
  const style = categoryStyle(category.color);
  return (
    <Card className="min-w-0 overflow-hidden border p-2.5" style={{ backgroundColor: `${style.backgroundColor}66`, borderColor: style.backgroundColor }}>
      <div className="flex items-stretch gap-2">
        <span className="flex w-9 shrink-0 items-center justify-center self-stretch rounded-lg" style={style}><Icon className="size-4" aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs text-muted-foreground" title={category.name}>{category.name}</p>
          <div className="mt-1 flex items-baseline gap-2"><p className="text-lg font-bold leading-tight text-foreground tabular-nums">{category.count}</p><p className="text-xs text-muted-foreground">Leads</p></div>
        </div>
      </div>
    </Card>
  );
}

/** Filter dropdown yang dapat dicari dengan label; nilai kosong berarti "Semua". */
function ArchiveFilter({ label, value, allLabel, options, loading, onChange }: { label: string; value: string; allLabel: string; options: { value: string; label: string }[]; loading?: boolean; onChange: (value: string) => void }) {
  return <div className="min-w-0"><p className="mb-1 text-xs font-medium text-foreground">{label}</p><SearchableSelect value={value || undefined} onChange={(next) => onChange(next ?? "")} placeholder={allLabel} options={options} loading={loading} searchPlaceholder="Cari..." triggerClassName="h-9 w-full bg-white text-sm" /></div>;
}

export default function LeadArchivePage() {
  const [page, setPage] = useState(1); const [limit, setLimit] = useState(10); const [tab, setTab] = useState<"all" | ArchiveCategory>("all");
  const [searchInput, setSearchInput] = useState(""); const [search, setSearch] = useState(""); const [projectId, setProjectId] = useState(""); const [sourceId, setSourceId] = useState(""); const [assignedUserId, setAssignedUserId] = useState(""); const [direction, setDirection] = useState<"asc" | "desc">("desc");
  const [selected, setSelected] = useState<string[]>([]); const [editing, setEditing] = useState<{ id: string; category?: ArchiveCategory; reason?: string | null } | null>(null); const [reactivateIds, setReactivateIds] = useState<string[] | null>(null); const [deleteIds, setDeleteIds] = useState<string[] | null>(null);
  useEffect(() => { const timer = window.setTimeout(() => { setSearch(searchInput.trim()); setPage(1); }, 300); return () => window.clearTimeout(timer); }, [searchInput]);
  const params = useMemo(() => ({ page, limit, search: search || undefined, category: tab === "all" ? undefined : tab, projectId: projectId || undefined, sourceId: sourceId || undefined, assignedUserId: assignedUserId || undefined, direction }), [page, limit, search, tab, projectId, sourceId, assignedUserId, direction]);
  const archive = useLeadArchive(params); const projectsQuery = useAllProjects(); const projects = projectsQuery.data?.data ?? []; const { sources } = useActiveLeadSources(); const { users } = useUsers();
  const rows = archive.data?.data ?? []; const meta = archive.data?.meta; const summary = archive.data?.summary ?? { total: 0, categories: [] };
  // Kategori nonaktif tetap tampil selama masih dipakai arsip.
  const categories = summary.categories.filter((category) => category.isActive || category.count > 0);
  const selectedHasDeals = rows.some((row) => selected.includes(row.id) && row.hasDeals);
  const selectedHasDealLost = rows.some((row) => selected.includes(row.id) && row.archiveCategory?.isSystem);
  const applyCategory = async (category: ArchiveCategory, reason: string) => { if (!editing) return; await archive.changeCategory({ id: editing.id, category, reason }); setEditing(null); };
  const confirmReactivate = async () => { if (!reactivateIds) return; if (reactivateIds.length === 1) await archive.reactivate(reactivateIds[0]); else await archive.bulkReactivate(reactivateIds); setSelected([]); setReactivateIds(null); };
  const confirmDelete = async () => { if (!deleteIds) return; if (deleteIds.length === 1) await archive.permanentDelete(deleteIds[0]); else await archive.bulkPermanentDelete(deleteIds); setSelected([]); setDeleteIds(null); };
  return <SidebarProvider className="overflow-hidden lg:h-svh"><AppSidebar /><SidebarInset className="w-0 min-w-0 lg:min-h-0">
    <MobileRecordList
      title="Arsip Leads"
      addLabel=""
      search={searchInput}
      onSearchChange={setSearchInput}
      searchPlaceholder="Cari nama Leads atau No. HP"
      stages={categories.map((item) => ({ id: item.id, name: `${item.name} (${item.count})` }))}
      stageId={tab === "all" ? undefined : tab}
      onStageChange={(value) => { setTab((value as ArchiveCategory | undefined) ?? "all"); setPage(1); setSelected([]); }}
      items={rows.map((row) => ({
        id: row.id,
        href: `/leads/${row.id}`,
        name: row.name,
        lines: [row.project?.name, [row.source?.name, row.stage?.name].filter(Boolean).join(" · "), row.archiveReason],
        badge: row.archiveCategory ? <span className="rounded-md px-2 py-0.5 text-sm font-medium" style={categoryStyle(row.archiveCategory.color)}>{row.archiveCategory.name}</span> : undefined,
        time: row.archivedAt,
      }))}
      total={meta?.total ?? 0}
      isLoading={archive.isLoading}
      errorText={archive.isError ? "Data arsip gagal dimuat." : undefined}
      onLoadMore={meta && rows.length < meta.total && limit < 100 ? () => { setLimit(Math.min(limit + 10, 100)); setPage(1); } : undefined}
      emptyText="Belum ada Lead yang diarsipkan."
    />
    <header className="hidden h-16 shrink-0 items-center gap-2 border-b bg-background px-4 md:flex">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mr-2 h-8 !self-center" />
      <div className="min-w-0">
        <Breadcrumb className="mt-1"><BreadcrumbList className="text-xs"><BreadcrumbItem>Leads Management</BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbPage>Arsip Leads</BreadcrumbPage></BreadcrumbItem></BreadcrumbList></Breadcrumb>
      </div>
    </header>
    <main className="hidden bg-neutral-surface p-3 md:block lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:overflow-hidden"><div className="mx-auto max-w-7xl space-y-3 lg:flex lg:min-h-0 lg:w-full lg:flex-1 lg:flex-col lg:[&>section:nth-of-type(3)]:min-h-0 lg:[&>section:nth-of-type(3)]:flex-1 lg:[&_thead_th]:px-2 lg:[&_thead_th]:py-1.5 lg:[&_thead_th]:text-[11px] lg:[&_tbody_td]:px-2 lg:[&_tbody_td]:py-1.5 lg:[&_tbody_td]:text-[11px]">
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(170px,1fr))]">
        <KpiCard title="Total Arsip" value={summary.total} note="Leads" Icon={Archive} className="border-blue-100 bg-blue-50/80" iconClassName="bg-blue-100 text-blue-600" />
        {categories.map((category) => <CategoryKpi key={category.id} category={category} />)}
      </section>
      <nav aria-label="Kategori arsip" className="flex overflow-x-auto border-b border-neutral-border bg-white">
        {[...categories.map((category) => ({ value: category.id, label: category.name, total: category.count })), { value: "all", label: "Semua Arsip", total: summary.total }].map(({ value, label, total }) => <button key={value} type="button" onClick={() => { setTab(value); setPage(1); setSelected([]); }} className={`flex min-w-32 flex-1 items-center justify-center gap-1.5 border-b-2 px-2 py-2.5 text-center text-xs font-semibold transition-colors ${tab === value ? "border-primary text-primary" : "border-transparent text-ink-tertiary hover:text-ink-secondary"}`}><span className="truncate">{label}</span><Badge className="h-5 min-w-5 rounded-lg border-0 bg-primary-surface px-1 text-[10px] font-semibold text-primary">{total}</Badge></button>)}
      </nav>
      <section className="grid items-end gap-3 rounded-xl border border-neutral-border bg-white p-3 sm:grid-cols-2 lg:grid-cols-[minmax(220px,1.6fr)_repeat(4,minmax(150px,1fr))]">
        <div className="relative sm:col-span-2 lg:col-span-1"><Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} className="h-9 bg-white pl-9" maxLength={100} placeholder="Cari nama Leads atau No. HP..." aria-label="Cari Lead" /></div>
        <ArchiveFilter label="Project" value={projectId} allLabel="Semua Project" loading={projectsQuery.isLoading} options={projects.map((project) => ({ value: project.id, label: project.name }))} onChange={(next) => { setProjectId(next); setPage(1); setSelected([]); }} />
        <ArchiveFilter label="Sumber Leads" value={sourceId} allLabel="Semua Sumber" options={sources.map((source) => ({ value: source.id, label: source.name }))} onChange={(next) => { setSourceId(next); setPage(1); setSelected([]); }} />
        <ArchiveFilter label="Sales" value={assignedUserId} allLabel="Semua Sales" options={users.map((user) => ({ value: user.id, label: user.name || user.email }))} onChange={(next) => { setAssignedUserId(next); setPage(1); setSelected([]); }} />
        <ArchiveFilter label="Urutkan" value={direction} allLabel="Terbaru Diarsipkan" options={[{ value: "desc", label: "Terbaru Diarsipkan" }, { value: "asc", label: "Terlama Diarsipkan" }]} onChange={(next) => { setDirection(next === "asc" ? "asc" : "desc"); setSelected([]); }} />
      </section>
      <div aria-hidden={selected.length === 0} className={`overflow-hidden transition-[max-height,opacity] duration-300 ease-out ${selected.length > 0 ? "max-h-24 opacity-100" : "max-h-0 opacity-0"}`}><section className="flex flex-wrap items-center gap-2 rounded-lg border bg-white p-3"><span className="mr-2 text-sm font-medium">{selected.length} dipilih</span><Button size="sm" variant="outline" title={selectedHasDealLost ? "Lead dari Deal Lost tidak dapat diaktifkan langsung" : undefined} disabled={archive.isMutating || selected.length === 0 || selectedHasDealLost} onClick={() => setReactivateIds(selected)}><RotateCcw /> Aktifkan Kembali</Button><Button size="sm" variant="outline" title={selectedHasDealLost ? "Kategori Deal Lost dikelola otomatis" : undefined} disabled={archive.isMutating || selected.length === 0 || selectedHasDealLost} onClick={() => setEditing({ id: "" })}><Pencil /> Ubah Kategori</Button><Button size="sm" variant="destructive" title={selectedHasDeals ? "Lead yang sudah memiliki Deal tidak dapat dihapus permanen" : undefined} disabled={archive.isMutating || selected.length === 0 || selectedHasDeals} onClick={() => setDeleteIds(selected)}><Trash2 /> Hapus Permanen</Button>{selectedHasDeals && <span className="text-xs text-muted-foreground">Lead dengan Deal tidak dapat dihapus permanen.</span>}{selectedHasDealLost && <span className="text-xs text-muted-foreground">Deal Lost dikelola melalui workflow Deal.</span>}</section></div>
      <section className="lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
        <ArchiveTable
          rows={rows}
          meta={meta}
          page={page}
          limit={limit}
          isLoading={archive.isLoading}
          isMutating={archive.isMutating}
          selected={selected}
          onSelectedChange={setSelected}
          onPageChange={(next) => { setPage(next); setSelected([]); }}
          onLimitChange={(next) => { setLimit(next); setPage(1); setSelected([]); }}
          onReactivate={(lead) => setReactivateIds([lead.id])}
          onEditCategory={(lead) => setEditing({ id: lead.id, category: lead.archiveCategory?.id ?? undefined, reason: lead.archiveReason })}
          onDelete={(lead) => setDeleteIds([lead.id])}
        />
      </section>
    </div></main>
    <CategoryDialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)} initialCategory={editing?.category} initialReason={editing?.reason} saving={archive.isMutating} onSave={async (category, reason) => { if (editing?.id) await applyCategory(category, reason); else { await archive.bulkChangeCategory({ ids: selected, category, reason }); setSelected([]); setEditing(null); } }} />
    <ConfirmModal isOpen={reactivateIds !== null} onClose={() => setReactivateIds(null)} onConfirm={() => void confirmReactivate()} title="Pulihkan Lead?" description={`${reactivateIds?.length ?? 0} Lead akan dikembalikan ke daftar Lead aktif. Aktivitas dan dokumennya tetap utuh.`} loading={archive.isMutating} tone="default" loadingLabel="Memulihkan..." confirmLabel="Pulihkan" />
    <ConfirmModal isOpen={deleteIds !== null} onClose={() => setDeleteIds(null)} onConfirm={() => void confirmDelete()} title="Hapus permanen Lead?" description={`Lead dan aktivitas terkait akan dihapus permanen. ${deleteIds?.length ?? 0} Lead dipilih dan tindakan ini tidak dapat dibatalkan.`} loading={archive.isMutating} confirmLabel="Hapus Permanen" />
  </SidebarInset></SidebarProvider>;
}
