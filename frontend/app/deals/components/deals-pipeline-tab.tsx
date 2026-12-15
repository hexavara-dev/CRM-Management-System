"use client";

import { toast } from "sonner";
import { dealStageBlockReason } from "./deal-stage-rules";
import { DndContext, DragOverlay, KeyboardSensor, MeasuringStrategy, PointerSensor, closestCorners, defaultDropAnimationSideEffects, pointerWithin, type CollisionDetection, type DragEndEvent, type DragOverEvent, type DragStartEvent, type DropAnimation, useDroppable, useSensor, useSensors } from "@dnd-kit/core";
import { useSortable, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { KanbanBoard, KanbanColumn } from "@/components/ui/kanban-board";
import { Card } from "@/components/ui/card";
import { useDeals, type DealFilters } from "@/hooks/use-deals";
import { usePipelineStages, type PipelineStage } from "@/hooks/use-pipeline-stages";
import type { Deal } from "@/types/deal";
import { formatRupiah, formatRupiahCompact } from "@/lib/helper";
import { CalendarDays, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { resolvePipelineColor } from "@/lib/pipeline-color";
import { cn } from "@/lib/utils";
import { applicableDealEvidences, DealStageEvidenceDialog, isDealEvidenceGrandfathered } from "./deal-stage-evidence-dialog";

const paymentLabel = { CASH: "Tunai", KPR: "KPR", KPR_SHARIA: "KPR Syariah" } as const;
const daysSince = (value?: string) => value ? Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 86_400_000)) : null;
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

function lastUpdateLabel(age: number | null) {
  if (age === null) return "-";
  return age === 0 ? "Hari ini" : `${age} hari`;
}

const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "?";

/** Kartu Deal bergaya sama dengan kartu pipeline Leads. */
function DealCard({ deal, accent, overlay = false }: { deal: Deal; accent: string; overlay?: boolean }) {
  const router = useRouter();
  const sortable = useSortable({ id: deal.id, data: { kind: "deal", deal }, disabled: overlay });
  const age = daysSince(deal.lastActivityAt);
  const customer = deal.lead?.customer;
  const name = customer ? `${customer.firstName} ${customer.lastName ?? ""}`.trim() : "Customer tidak tersedia";
  const bankName = deal.paymentMethod === "CASH" ? undefined : deal.financingBank?.name || deal.bankName;
  const amount = Number(deal.amount ?? deal.expectedAmount ?? 0) || 0;
  return (
    <article
      ref={overlay ? undefined : sortable.setNodeRef}
      style={overlay ? undefined : { transform: CSS.Transform.toString(sortable.transform), transition: sortable.transition ?? "transform 180ms cubic-bezier(0.2, 0, 0, 1)", willChange: "transform" }}
      {...(!overlay ? sortable.attributes : {})}
      {...(!overlay ? sortable.listeners : {})}
      onClick={() => !overlay && router.push(`/deals/${deal.id}`)}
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
          <p className="truncate text-[11px] text-ink-tertiary">{customer?.phoneNumber || "-"}</p>
        </div>
      </div>

      <div className="mt-3 space-y-1.5">
        <span className="block max-w-full truncate rounded-md bg-[#EEF4FF] px-2 py-1 text-[11px] font-medium text-primary" title={deal.unit?.variant.product.name}>
          {deal.unit?.variant.product.name ?? "Tanpa product"}
        </span>
        <p className="break-words text-[11px] leading-4 text-ink-secondary">
          Unit {deal.unit?.code ?? "-"} · {paymentLabel[deal.paymentMethod]}{bankName ? ` · ${bankName}` : ""}
        </p>
      </div>

      <p className="mt-2.5 text-base leading-6 font-bold tracking-tight text-ink" title={formatRupiah(amount)}>{formatRupiahCompact(amount)}</p>

      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-dashed border-neutral-border pt-2.5 text-[11px] text-ink-secondary">
        <span className="flex min-w-0 items-center gap-1.5">
          <UserRound className="size-3.5 shrink-0 text-ink-subtle" />
          <span className="truncate font-medium text-ink-secondary">{deal.assignedUser?.name || deal.assignedUser?.email || "-"}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1 rounded-full bg-neutral-focus px-2 py-0.5 font-medium text-ink-secondary" title="Last Update">
          <CalendarDays className="size-3" />
          {lastUpdateLabel(age)}
        </span>
      </div>
    </article>
  );
}

function Lane({ id, name, color, deals, dropState, blockedText }: { id: string; name: string; color?: string | null; deals: Deal[]; dropState?: "allowed" | "blocked"; blockedText?: string }) {
  const drop = useDroppable({ id, data: { kind: "stage" } });
  const accent = resolvePipelineColor(color, "#98A2B3");
  // Nilai Decimal dari API bisa berupa string; dikonversi agar dijumlah, bukan disambung.
  const total = deals.reduce((sum, deal) => sum + (Number(deal.amount ?? deal.expectedAmount ?? 0) || 0), 0);
  const isTarget = dropState !== undefined;
  return (
    <KanbanColumn title={name} count={deals.length} subtitle={formatRupiahCompact(total)} color={color} highlight={dropState} bodyRef={drop.setNodeRef}>
      <SortableContext items={deals.map((deal) => deal.id)} strategy={verticalListSortingStrategy}>
        {isTarget && <div className={cn("grid min-h-24 place-items-center rounded-xl border-2 border-dashed px-2 text-center text-xs font-medium transition-all", dropState === "allowed" ? "border-primary/40 bg-primary/[0.05] text-primary" : "border-destructive/40 bg-destructive/[0.05] text-destructive")}>{dropState === "allowed" ? "Lepaskan untuk memindahkan Deal" : blockedText || "Deal tidak dapat dipindah ke fase ini"}</div>}
        {deals.map((deal) => <DealCard key={deal.id} deal={deal} accent={accent} />)}
      </SortableContext>
      {!deals.length && !isTarget && <p className="grid min-h-[162px] flex-1 place-items-center rounded-xl border border-dashed border-neutral-border bg-white/60 px-2 text-center text-xs text-ink-subtle">Belum ada Deal</p>}
    </KanbanColumn>
  );
}

export function DealsPipelineTab({ filters = {}, hiddenStageIds = [] }: { filters?: DealFilters; hiddenStageIds?: string[] }) {
  const router = useRouter(); const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const { data: configured = [], isLoading: stagesLoading } = usePipelineStages("deal");
  const { deals, isLoading, transitionDealStage, isTransitioning } = useDeals({ ...filters, page: 1, limit: 100 });
  const [active, setActive] = useState<Deal | null>(null);
  const [overStageId, setOverStageId] = useState<string | null>(null);
  const [pending, setPending] = useState<{ deal: Deal; stage: PipelineStage } | null>(null);
  const stages = useMemo(() => configured.filter((stage) => stage.isActive && !hiddenStageIds.includes(stage.id)).sort((a, b) => a.position - b.position), [configured, hiddenStageIds]);
  const byStage = useMemo(() => Object.fromEntries(stages.map((stage) => [stage.id, deals.filter((deal) => deal.stageId === stage.id)])), [deals, stages]);
  const move = async (deal: Deal, target: PipelineStage, documents: { name: string; file: File }[] = []) => {
    if (!deal.stageId) return;
    await transitionDealStage({ id: deal.id, targetStageId: target.id, expectedSourceStageId: deal.stageId, documents });
  };
  const stageFromEvent = (event: DragOverEvent | DragEndEvent) => event.over?.data.current?.kind === "stage"
    ? String(event.over.id)
    : (event.over?.data.current?.deal as Deal | undefined)?.stageId;
  const dropState = (stage: PipelineStage) => {
    if (!active || stage.id === active.stageId) return undefined;
    return dealStageBlockReason(active, stage, configured) ? "blocked" as const : "allowed" as const;
  };
  const requestMove = async (deal: Deal, target: PipelineStage) => {
    const source = configured.find((stage) => stage.id === deal.stageId);
    if (!source || source.id === target.id) return;
    const blocked = dealStageBlockReason(deal, target, configured);
    if (blocked) {
      toast.error(blocked);
      return;
    }
    const forward = target.position > source.position;
    if (forward && !isDealEvidenceGrandfathered(deal, target, configured) && applicableDealEvidences(target, deal).length > 0) {
      setPending({ deal, stage: target });
      return;
    }
    try {
      await move(deal, target);
    } catch {
      // Toast ditangani mutation.
    }
  };
  if (stagesLoading || isLoading) return <div className="grid h-72 place-items-center rounded-xl border text-sm text-muted-foreground">Memuat pipeline…</div>;
  if (!stages.length) return <Card className="p-8 text-center text-sm">Belum ada fase yang ditampilkan. Atur kolom lewat tombol Columns, atau konfigurasi di <button className="font-medium text-primary underline" onClick={() => router.push("/crm-configuration/deals-pipeline")}>Konfigurasi Deals Pipeline</button>.</Card>;
  return <>
  <DndContext sensors={sensors} collisionDetection={laneFirstCollision} measuring={{ droppable: { strategy: MeasuringStrategy.Always } }} autoScroll onDragStart={(event: DragStartEvent) => setActive(event.active.data.current?.deal as Deal)} onDragOver={(event) => setOverStageId(stageFromEvent(event) ?? null)} onDragCancel={() => { setActive(null); setOverStageId(null); }} onDragEnd={async (event) => { const deal = event.active.data.current?.deal as Deal | undefined; const destination = stageFromEvent(event); const target = configured.find((stage) => stage.id === destination); setActive(null); setOverStageId(null); if (!deal || !target || target.id === deal.stageId) return; await requestMove(deal, target); }}>
    <KanbanBoard className="mt-1" columns={stages.map((stage) => ({ id: stage.id, color: stage.color }))}>
      {stages.map((stage) => <Lane key={stage.id} id={stage.id} name={stage.name} color={stage.color} deals={byStage[stage.id] ?? []} dropState={overStageId === stage.id ? dropState(stage) : undefined} blockedText={active ? dealStageBlockReason(active, stage, configured) ?? undefined : undefined} />)}
    </KanbanBoard>
    <DragOverlay dropAnimation={dropAnimation} adjustScale={false}>{active ? <DealCard deal={active} accent={resolvePipelineColor(configured.find((stage) => stage.id === active.stageId)?.color, "#98A2B3")} overlay /> : null}</DragOverlay>
  </DndContext>
  {pending && <DealStageEvidenceDialog
    key={`${pending.deal.id}:${pending.stage.id}`}
    deal={pending.deal}
    stage={pending.stage}
    stages={configured}
    open
    saving={isTransitioning}
    onCancel={() => setPending(null)}
    onSave={async (documents) => {
      try {
        await move(pending.deal, pending.stage, documents);
        setPending(null);
      } catch {
        // Toast ditangani mutation; dialog tetap terbuka agar file dapat diperbaiki.
      }
    }}
  />}
  </>;
}
