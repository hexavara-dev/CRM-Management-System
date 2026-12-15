"use client";

import { LabelBadge } from "@/app/crm-configuration/leads-label/label-icons";
import { DndContext, DragOverlay, KeyboardSensor, MeasuringStrategy, PointerSensor, closestCorners, defaultDropAnimationSideEffects, pointerWithin, type CollisionDetection, type DragEndEvent, type DragOverEvent, type DragStartEvent, type DropAnimation, useDroppable, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Phone, Search, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useMemo, useState } from "react";
import { KanbanBoard, KanbanColumn } from "@/components/ui/kanban-board";

import { useAuth } from "@/components/auth/auth-provider";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useLeadLabels } from "@/hooks/use-lead-labels";
import { useLeads } from "@/hooks/use-leads";
import { leadStageMoveState, useLeadStageMove } from "@/app/leads/components/use-lead-stage-move";
import { type PipelineStage, usePipelineStages } from "@/hooks/use-pipeline-stages";
import { useAllProjects } from "@/hooks/use-projects";
import { useActiveLeadSources } from "@/hooks/use-lead-sources";
import { useUsers } from "@/hooks/use-users";
import { cn } from "@/lib/utils";
import { resolvePipelineColor } from "@/lib/pipeline-color";
import type { Lead } from "@/types/lead";

const dropAnimation: DropAnimation = {
  duration: 180,
  easing: "cubic-bezier(0.2, 0, 0, 1)",
  sideEffects: defaultDropAnimationSideEffects({ styles: { active: { opacity: "0.18" } } }),
};
/**
 * Kolom yang berisi pointer selalu menang. `closestCorners` saja membandingkan
 * keempat sudut overlay, sehingga kolom tinggi atau kosong kalah dari kartu di
 * kolom sebelah dan drop ke kolom kosong tidak terdeteksi. Sensor keyboard
 * (tanpa koordinat pointer) tetap memakai `closestCorners`.
 */
const laneFirstCollision: CollisionDetection = (args) => {
  const lanes = pointerWithin({
    ...args,
    droppableContainers: args.droppableContainers.filter((container) => container.data.current?.kind === "stage"),
  });
  return lanes.length ? lanes : closestCorners(args);
};

const lastContactAt = (lead: Lead) => lead.activities?.[0]?.createdAt || lead.createdAt;

const contactAge = (lead: Lead) => {
  const days = Math.max(0, Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(lastContactAt(lead)).setHours(0, 0, 0, 0)) / 86_400_000));
  return days === 0 ? "Hari ini" : `${days} hari`;
};

const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "?";

function PipelineCard({ lead, accent, overlay = false }: { lead: Lead; accent: string; overlay?: boolean }) {
  const router = useRouter();
  const sortable = useSortable({ id: lead.id, data: { kind: "lead", lead }, disabled: overlay });
  const name = `${lead.customer.firstName} ${lead.customer.lastName || ""}`.trim();
  const source = [lead.source?.name, lead.campaign?.name].filter(Boolean).join(" - ") || "-";

  return (
    <article
      ref={overlay ? undefined : sortable.setNodeRef}
      style={overlay ? undefined : { transform: CSS.Transform.toString(sortable.transform), transition: sortable.transition ?? "transform 180ms cubic-bezier(0.2, 0, 0, 1)", willChange: "transform" }}
      {...(!overlay ? sortable.attributes : {})}
      {...(!overlay ? sortable.listeners : {})}
      onClick={() => !overlay && router.push(`/leads/${lead.id}`)}
      className={cn(
        "group relative cursor-grab overflow-hidden rounded-xl border border-neutral-border bg-white p-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.05)] active:cursor-grabbing",
        "transition-[box-shadow,border-color,translate] duration-200 ease-out hover:-translate-y-0.5 hover:border-transparent hover:shadow-[0_10px_24px_-10px_rgba(16,24,40,0.25)]",
        sortable.isDragging && "opacity-[0.18]",
        overlay && "w-[276px] rotate-[1.5deg] cursor-grabbing shadow-2xl ring-2 ring-primary/15",
      )}
    >
      {/* Aksen warna fase yang memanjang dari atas saat kartu di-hover. */}
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 origin-top scale-y-0 transition-transform duration-300 ease-out group-hover:scale-y-100" style={{ backgroundColor: accent }} />

      <div className="flex items-center gap-2.5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-transform duration-200 group-hover:scale-105" style={{ backgroundColor: `${accent}22`, color: accent }}>
          {initials(name)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold text-ink transition-colors group-hover:text-primary">{name}</p>
          <p className="truncate text-[11px] text-ink-tertiary">{lead.customer.phoneNumber || "-"}</p>
        </div>
      </div>

      <div className="mt-3 space-y-1.5">
        <span className="block max-w-full truncate rounded-md bg-[#EEF4FF] px-2 py-1 text-[11px] font-medium text-primary" title={lead.project?.name || lead.location?.name}>
          {lead.project?.name || lead.location?.name || "Belum pilih product"}
        </span>
        {/* Sumber lengkap sampai campaign, mis. "Meta Ads - Ads Des 2026". */}
        <p className="break-words text-[11px] leading-4 text-ink-secondary">{source}</p>
      </div>

      {(lead.labels ?? []).length > 0 && (
        <div className="mt-2 flex min-w-0 flex-wrap gap-1">
          {(lead.labels ?? []).map((label) => (
            <LabelBadge key={label.id} name={label.name} color={resolvePipelineColor(label.color, "#667085")} icon={label.icon} className="gap-1 px-2 py-0.5 text-[11px] [&_svg]:size-3" />
          ))}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-dashed border-neutral-border pt-2.5 text-[11px] text-ink-secondary">
        <span className="flex min-w-0 items-center gap-1.5">
          <UserRound className="size-3.5 shrink-0 text-ink-subtle" />
          <span className="truncate font-medium text-ink-secondary">{lead.assignedUser?.name || "-"}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1 rounded-full bg-neutral-focus px-2 py-0.5 font-medium text-ink-secondary" title="Last Contact">
          <Phone className="size-3" />
          {contactAge(lead)}
        </span>
      </div>
    </article>
  );
}

function StageLane({ stage, leads, dropState }: { stage: PipelineStage; leads: Lead[]; dropState?: "allowed" | "blocked" | "evidence" }) {
  const droppable = useDroppable({ id: stage.id, data: { kind: "stage", stage } });
  // Semua kartu ditampilkan; board di-scroll ke bawah.
  const shown = leads;
  const isTarget = dropState !== undefined;

  return (
    <KanbanColumn title={stage.name} count={leads.length} color={stage.color} highlight={dropState} bodyRef={droppable.setNodeRef}>
      <SortableContext items={shown.map((lead) => lead.id)} strategy={verticalListSortingStrategy}>
        {isTarget && <div className={cn("grid min-h-24 place-items-center rounded-lg border-2 border-dashed px-2 text-center text-xs font-medium transition-all", dropState === "allowed" ? "border-primary/40 bg-primary/[0.05] text-primary" : dropState === "evidence" ? "border-amber-400/60 bg-amber-50 text-amber-800" : "border-destructive/40 bg-destructive/[0.05] text-destructive")}>{dropState === "allowed" ? "Lepaskan untuk memindahkan Lead" : dropState === "evidence" ? "Lepaskan untuk mengisi evidence fase ini" : "Fase ini tidak dapat dilompati"}</div>}
        {shown.map((lead) => <PipelineCard key={lead.id} lead={lead} accent={resolvePipelineColor(stage.color, "#98A2B3")} />)}
      </SortableContext>
      {leads.length === 0 && !isTarget && <p className="grid min-h-[162px] flex-1 place-items-center rounded-xl border border-dashed border-neutral-border bg-white/60 px-2 text-center text-xs text-ink-subtle">Belum ada Lead</p>}
    </KanbanColumn>
  );
}

export type LeadDateRange = { from: string; to: string };

export function LeadsPipelineTab({
  dateRange,
  periodFilter,
}: {
  dateRange: LeadDateRange;
  /** Pemilih periode dari halaman, ditaruh sebagai kotak terakhir di baris filter. */
  periodFilter?: ReactNode;
}) {
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [projectId, setProjectId] = useState("all");
  const [salesId, setSalesId] = useState("all");
  const [sourceId, setSourceId] = useState("all");
  const [labelId, setLabelId] = useState("all");
  const [activeLead, setActiveLead] = useState<Lead>();
  const [overStageId, setOverStageId] = useState<string | null>(null);

  const leadsQuery = useLeads({ page: 1, limit: 100, useServerPagination: true, additionalParams: { projectId: projectId === "all" ? undefined : projectId, labelId: labelId === "all" ? undefined : labelId,assignedUserId: user?.role === "owner" ? undefined : user?.id, isDeleted: false, converted: false }, getAll: true, fetchAllPages: true });
  const stagesQuery = usePipelineStages("lead");
  const stages = useMemo(
    () => (stagesQuery.data ?? []).filter((stage) => stage.isActive),
    [stagesQuery.data],
  );
  const { users } = useUsers();
  const { sources } = useActiveLeadSources();
  const projectsQuery = useAllProjects({ isActive: true });
  const projects = projectsQuery.data?.data ?? [];
  const labelsQuery = useLeadLabels(undefined, 1, 100);
  const labels = (labelsQuery.data?.data ?? []).filter((label) => label.isActive);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  const filtered = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase("id-ID");
    return leadsQuery.leads.filter((lead) => {
      const name = `${lead.customer.firstName} ${lead.customer.lastName || ""}`.toLocaleLowerCase("id-ID");
      const leadDate = lead.createdAt.slice(0, 10);
      return (!needle || name.includes(needle) || (lead.customer.phoneNumber || "").includes(needle)) && (salesId === "all" || lead.assignedUser?.id === salesId) && (sourceId === "all" || lead.source?.id === sourceId) && (!dateRange.from || leadDate >= dateRange.from) && (!dateRange.to || leadDate <= dateRange.to);
    });
  }, [dateRange, leadsQuery.leads, salesId, search, sourceId]);
  const sortedStages = useMemo(() => [...stages].sort((a, b) => a.position - b.position), [stages]);
  const grouped = useMemo(() => Object.fromEntries(sortedStages.map((stage) => [stage.id, filtered.filter((lead) => lead.stageId === stage.id)])) as Record<string, Lead[]>, [filtered, sortedStages]);

  const handleDragStart = (event: DragStartEvent) => {
    if (event.active.data.current?.kind === "lead") setActiveLead(event.active.data.current.lead as Lead);
  };
  const stageFromEvent = (event: DragOverEvent | DragEndEvent) => event.over?.data.current?.kind === "stage"
    ? String(event.over.id)
    : (event.over?.data.current?.lead as Lead | undefined)?.stageId;
  const stageMove = useLeadStageMove({
    stages,
    transitionLeadStage: leadsQuery.transitionLeadStage,
    transitionLeadStageWithViewing: leadsQuery.transitionLeadStageWithViewing,
    saving: leadsQuery.isTransitioningStage,
  });
  const dropState = (stage: PipelineStage) => (activeLead ? leadStageMoveState(activeLead, stage, sortedStages) : undefined);
  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveLead(undefined);
    setOverStageId(null);
    if (!event.over || event.active.data.current?.kind !== "lead") return;
    const targetStage = event.over.data.current?.kind === "stage" ? (event.over.data.current.stage as PipelineStage) : sortedStages.find((stage) => stage.id === stageFromEvent(event));
    if (!targetStage) return;
    await stageMove.requestMove(event.active.data.current.lead as Lead, targetStage);
  };

  return (
    <div className="space-y-2 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
      {/* Baris filter sama dengan List Leads: label di atas, tinggi kontrol seragam. */}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[minmax(220px,1.6fr)_repeat(5,minmax(140px,1fr))]">
        <label className="space-y-1">
          <span aria-hidden="true" className="invisible block text-xs font-medium">Pencarian</span>
          <span className="relative block">
          <span className="sr-only">Cari nama atau nomor HP</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari nama atau nomor HP..." className="h-9 pl-9 text-sm" />
          </span>
        </label>
        <label className="space-y-1">
          <span className="block text-xs font-medium">Product</span>
          <SearchableSelect value={projectId === "all" ? undefined : projectId} onChange={(value) => setProjectId(value ?? "all")} placeholder="Semua Product" options={projects.map((project) => ({ value: project.id, label: project.name }))} loading={projectsQuery.isLoading} searchPlaceholder="Cari product..." triggerClassName="h-9 w-full text-sm" />
        </label>
        <label className="space-y-1">
          <span className="block text-xs font-medium">Assigned Sales</span>
          <SearchableSelect value={salesId === "all" ? undefined : salesId} onChange={(value) => setSalesId(value ?? "all")} placeholder="Semua Sales" options={users.map((sales) => ({ value: sales.id, label: sales.name }))} disabled={user?.role !== "owner"} searchPlaceholder="Cari sales..." triggerClassName="h-9 w-full text-sm" />
        </label>
        <label className="space-y-1">
          <span className="block text-xs font-medium">Asal Leads</span>
          <SearchableSelect value={sourceId === "all" ? undefined : sourceId} onChange={(value) => setSourceId(value ?? "all")} placeholder="Semua Sumber" options={sources.map((source) => ({ value: source.id, label: source.name }))}  searchPlaceholder="Cari sumber..." triggerClassName="h-9 w-full text-sm" />
        </label>
        <label className="space-y-1">
          <span className="block text-xs font-medium">Prospek</span>
          <SearchableSelect value={labelId === "all" ? undefined : labelId} onChange={(value) => setLabelId(value ?? "all")} placeholder="Semua Prospek" options={labels.map((label) => ({ value: label.id, label: label.name }))} loading={labelsQuery.isLoading} searchPlaceholder="Cari prospek..." triggerClassName="h-9 w-full text-sm" />
        </label>
        {periodFilter && (
          <div className="space-y-1">
            <span className="block text-xs font-medium">Periode Leads</span>
            {periodFilter}
          </div>
        )}
      </div>

      {leadsQuery.isLoading || stagesQuery.isLoading ? (
        <div className="flex h-64 items-center justify-center rounded-xl border text-sm text-muted-foreground">Memuat pipeline...</div>
      ) : (
        <DndContext sensors={sensors} collisionDetection={laneFirstCollision}measuring={{ droppable: { strategy: MeasuringStrategy.Always } }} autoScroll onDragStart={handleDragStart} onDragOver={(event) => setOverStageId(stageFromEvent(event) ?? null)} onDragCancel={() => { setActiveLead(undefined); setOverStageId(null); }} onDragEnd={handleDragEnd}>
          <KanbanBoard className="mt-3" columns={sortedStages.map((stage) => ({ id: stage.id, color: stage.color }))}>
            {sortedStages.map((stage) => <StageLane key={stage.id} stage={stage} leads={grouped[stage.id] ?? []} dropState={overStageId === stage.id ? dropState(stage) : undefined} />)}
          </KanbanBoard>
          <DragOverlay dropAnimation={dropAnimation} adjustScale={false}>{activeLead ? <PipelineCard lead={activeLead} accent={resolvePipelineColor(activeLead.stage?.color, "#98A2B3")} overlay /> : null}</DragOverlay>
        </DndContext>
      )}

      {stageMove.dialogs}
      {/* Legacy dialog retained below only temporarily during source transition.
      <Dialog open={!!pendingMove} onOpenChange={(open) => !open && !isMoving && setPendingMove(undefined)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Lengkapi Evidence Tahapan</DialogTitle>
            <DialogDescription>
              Upload evidence wajib sebelum {pendingMove?.lead.customer.firstName ?? "Lead"} dipindahkan ke {pendingMove?.stage.name ?? "tahapan tujuan"}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {requiredEvidence.map((evidence) => {
              const key = evidence.id ?? evidence.name;
              const accept = evidence.fileTypes.flatMap((type) => ({ PDF: [".pdf"], DOC: [".doc", ".docx"], IMAGE: [".jpg", ".jpeg", ".png", ".webp"], SHEET: [".xls", ".xlsx"] })[type]).join(",");
              return (
                <label key={key} className="block rounded-lg border p-3">
                  <span className="flex items-center gap-2 text-sm font-semibold"><Paperclip className="size-4" />{evidence.name}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">Format: {evidence.fileTypes.join(", ")} · maksimal 10 MB</span>
                  <Input type="file" accept={accept} disabled={isMoving} className="mt-2" onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) setEvidenceFiles((current) => ({ ...current, [key]: file }));
                  }} />
                </label>
              );
            })}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={isMoving} onClick={() => setPendingMove(undefined)}>Batal</Button>
            <Button type="button" disabled={isMoving || requiredEvidence.some((evidence) => !evidenceFiles[evidence.id ?? evidence.name])} onClick={confirmMove}>
              {isMoving ? <><Loader2 className="size-4 animate-spin" /> Memindahkan...</> : "Upload & Pindahkan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog> */}
    </div>
  );
}
