"use client";

import { ActivityTimelineTab } from "@/app/leads/[id]/components/tabs/activity-timeline-tab";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { PipelineStage } from "@/hooks/use-pipeline-stages";
import type { Activity, Attachment } from "@/lib/data";
import { formatRupiah } from "@/lib/helper";
import { pipelineTextColor, resolvePipelineColor } from "@/lib/pipeline-color";
import type { DealPayment } from "@/types/deal";
import {
  CircleDollarSign,
  ClipboardList,
  FileText,
  Info,
  Layers3,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
} from "lucide-react";
import { useMemo, useState } from "react";

type DealSummary = {
  stageId?: string | null;
  stage?: { name?: string | null; color?: string | null } | null;
};

const formatDate = (value?: string | null) =>
  value
    ? new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(new Date(value))
    : "-";

/** Kelompok jenis aktivitas untuk kartu ringkasan dan filter, sama dengan tab Activities Lead. */
function activityGroup(type: string) {
  const normalized = type.toLowerCase();
  if (["visit", "survey", "meeting"].some((key) => normalized.includes(key))) return "Visit / Survey";
  if (["penawaran", "proposal", "quotation"].some((key) => normalized.includes(key))) return "Penawaran";
  if (["call", "follow", "task"].some((key) => normalized.includes(key))) return "Follow Up (FU)";
  if (normalized.includes("note")) return "Catatan";
  if (normalized === "stage_changed") return "Perubahan Fase";
  if (normalized.startsWith("lost_")) return "Lost Deal";
  if (normalized === "conversion") return "Konversi Lead";
  return "Lainnya";
}

function PanelTitle({
  icon: Icon,
  title,
  action,
}: {
  icon: typeof Info;
  title: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h3 className="flex items-center gap-2 text-sm font-bold text-[#102A56]">
        <Icon className="size-4 text-[#1769FF]" />
        {title}
      </h3>
      {action}
    </div>
  );
}

export function DealActivitiesTab({
  deal,
  stages,
  activities,
  attachments,
  payments,
  latestNote,
  changingStage,
  onAddActivity,
  onEditNote,
  onChangeStage,
  onOpenOverview,
}: {
  deal: DealSummary;
  stages: PipelineStage[];
  activities: Activity[];
  attachments: Attachment[];
  payments: DealPayment[];
  latestNote?: string;
  changingStage: boolean;
  onAddActivity: () => void;
  onEditNote: () => void;
  /** Mengikuti alur pindah fase Deal yang sama dengan header (evidence & maju satu fase). */
  onChangeStage: (stageId: string) => void;
  onOpenOverview: () => void;
}) {
  const [filter, setFilter] = useState("all");
  const [targetStageId, setTargetStageId] = useState("");

  const sorted = useMemo(
    () => [...activities].sort((a, b) => +b.createdAt - +a.createdAt),
    [activities],
  );
  const filtered = filter === "all" ? sorted : sorted.filter((activity) => activityGroup(activity.type) === filter);
  const count = (group: string) => sorted.filter((activity) => activityGroup(activity.type) === group).length;
  const stats = [
    { label: "Total Aktivitas", value: sorted.length, icon: Layers3, tone: "bg-[#EDF4FF] text-[#1769FF]" },
    { label: "Follow Up (FU)", value: count("Follow Up (FU)"), icon: Phone, tone: "bg-[#EDF2FF] text-[#4F46E5]" },
    { label: "Penawaran", value: count("Penawaran"), icon: ClipboardList, tone: "bg-[#F3E8FF] text-[#9333EA]" },
    { label: "Visit / Survey", value: count("Visit / Survey"), icon: MapPin, tone: "bg-[#E8F8EE] text-[#16A34A]" },
  ];

  const activeStages = stages.filter((stage) => stage.isActive).sort((a, b) => a.position - b.position);
  const source = activeStages.find((stage) => stage.id === deal.stageId);
  const stageBlocked = (stage: PipelineStage) =>
    stage.id === deal.stageId || !source || stage.position > source.position + 1;

  const activePayments = payments.filter((payment) => payment.status !== "CANCELLED");
  const paidTotal = activePayments.filter((payment) => payment.status === "PAID").reduce((sum, payment) => sum + payment.amount, 0);
  const nextPayment = activePayments
    .filter((payment) => payment.status === "PENDING")
    .sort((a, b) => +new Date(a.dueDate ?? a.createdAt) - +new Date(b.dueDate ?? b.createdAt))[0];
  const stageColor = resolvePipelineColor(deal.stage?.color || "#667085", "#667085");

  return (
    <div className="grid items-start gap-3 xl:grid-cols-12">
      <section className="rounded-lg border border-[#E4E7EC] bg-white p-3 xl:col-span-8">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#102A56]">
          <ClipboardList className="size-4 text-[#1769FF]" />
          Aktivitas Deal
        </h2>

        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {stats.map(({ label, value, icon: Icon, tone }) => (
            <div key={label} className="flex min-h-[58px] items-center gap-2.5 rounded-md bg-[#F6F8FC] px-3 py-2">
              <span className={`flex size-8 shrink-0 items-center justify-center rounded-md ${tone}`}>
                <Icon className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[10px] text-[#667085]">{label}</p>
                <p className="text-base font-bold leading-5 text-[#102A56]">{value}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-[#102A56]">Timeline Aktivitas</h3>
          <div className="flex items-center gap-2">
            <Select value={filter} onValueChange={setFilter}>
              <SelectTrigger className="h-8 w-36 text-[10px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Aktivitas</SelectItem>
                {[...new Set(sorted.map((activity) => activityGroup(activity.type)))].map((label) => (
                  <SelectItem key={label} value={label}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button size="sm" className="h-8 text-[10px]" onClick={onAddActivity}>
              <Plus className="size-3.5" />
              Tambah Aktivitas
            </Button>
          </div>
        </div>

        <ActivityTimelineTab activities={filtered} attachments={attachments} entityLabel="deal" showHeader={false} />
      </section>

      <aside className="space-y-3 xl:col-span-4">
        <section className="rounded-lg border border-[#E4E7EC] bg-white p-3">
          <PanelTitle icon={RefreshCw} title="Ubah Fase Deal" action={<Info className="size-3.5 text-[#1769FF]" />} />
          <div className="mb-2 flex items-center gap-2 text-[10px]">
            <span className="text-[#667085]">Fase Saat Ini</span>
            <span
              className="rounded px-1.5 py-0.5 text-[9px] font-semibold"
              style={{ color: pipelineTextColor(stageColor), backgroundColor: stageColor }}
            >
              {deal.stage?.name || "-"}
            </span>
          </div>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <Select value={targetStageId} onValueChange={setTargetStageId}>
              <SelectTrigger className="h-8 text-[10px]">
                <SelectValue placeholder="Pilih fase..." />
              </SelectTrigger>
              <SelectContent>
                {activeStages.map((stage) => (
                  <SelectItem key={stage.id} value={stage.id} disabled={stageBlocked(stage)}>
                    {stage.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              className="h-8 px-3 text-[10px]"
              disabled={!targetStageId || targetStageId === deal.stageId || changingStage}
              onClick={() => {
                onChangeStage(targetStageId);
                setTargetStageId("");
              }}
            >
              Simpan
            </Button>
          </div>
        </section>

        <section className="rounded-lg border border-[#E4E7EC] bg-white p-3">
          <PanelTitle
            icon={CircleDollarSign}
            title="Pembayaran"
            action={
              <button type="button" onClick={onOpenOverview} className="text-[9px] font-semibold text-[#1769FF]">
                Lihat Semua
              </button>
            }
          />
          <div className="space-y-1 text-[10px] leading-4">
            <p className="flex justify-between gap-2 text-[#475467]">
              <span>Sudah dibayar</span>
              <span className="font-semibold text-[#102A56]">{formatRupiah(paidTotal)}</span>
            </p>
            {nextPayment ? (
              <div className="mt-2 rounded-md bg-[#F6F8FC] p-2">
                <p className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#102A56]">{nextPayment.stageName}</span>
                  <span className="rounded bg-[#FFF6ED] px-1.5 py-0.5 text-[9px] font-semibold text-[#C4320A]">
                    Menunggu
                  </span>
                </p>
                <p className="mt-1 text-[#475467]">
                  {formatRupiah(nextPayment.amount)} · jatuh tempo {formatDate(nextPayment.dueDate)}
                </p>
              </div>
            ) : (
              <p className="text-[#667085]">
                {activePayments.length ? "Tidak ada pembayaran yang menunggu." : "Belum ada jadwal pembayaran."}
              </p>
            )}
          </div>
        </section>

        <section className="rounded-lg border border-[#E4E7EC] bg-white p-3">
          <PanelTitle
            icon={FileText}
            title="Catatan Singkat"
            action={
              <button type="button" onClick={onEditNote} className="flex items-center gap-1 text-[9px] font-semibold text-[#1769FF]">
                <Pencil className="size-3" />
                Edit
              </button>
            }
          />
          <p className="whitespace-pre-line text-[10px] leading-4 text-[#475467]">{latestNote || "Belum ada catatan."}</p>
        </section>
      </aside>
    </div>
  );
}
