"use client";

import { ActivityTimelineTab } from "@/app/leads/[id]/components/tabs/activity-timeline-tab";
import { Button } from "@/components/ui/button";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { InfoHint } from "@/app/leads/[id]/components/tabs/activities-tab";
import { dealStageBlockReason } from "../../components/deal-stage-rules";
import { LEAD_LABEL_ICONS } from "@/app/crm-configuration/leads-label/label-icons";
import { activityColor, type LeadActivityType, useLeadActivityTypeCatalog } from "@/hooks/use-lead-activity-types";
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
  Pencil,
  Plus,
  RefreshCw,
  Tag,
  type LucideIcon,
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

/**
 * Kelompok jenis aktivitas untuk kartu ringkasan dan filter. Aktivitas baru menyimpan ID dari
 * konfigurasi Leads Activity; data lama dan aktivitas sistem memakai pemetaan bawaan.
 */
function activityGroup(type: string, types?: Map<string, LeadActivityType>) {
  const configured = types?.get(type);
  if (configured) return configured.name;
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
    <div className="mb-4 flex items-center justify-between gap-3">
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
  /** Mengikuti alur pindah fase Deal yang sama dengan header (evidence fase tujuan, boleh lompat fase). */
  onChangeStage: (stageId: string) => void;
  onOpenOverview: () => void;
}) {
  const activityTypes = useLeadActivityTypeCatalog();
  const [filter, setFilter] = useState("all");
  const [targetStageId, setTargetStageId] = useState("");

  const sorted = useMemo(
    () => [...activities].sort((a, b) => +b.createdAt - +a.createdAt),
    [activities],
  );
  const groupOf = (type: string) => activityGroup(type, activityTypes.byId);
  const filtered = filter === "all" ? sorted : sorted.filter((activity) => groupOf(activity.type) === filter);
  // Kartu statistik: total + setiap jenis aktivitas aktif dari konfigurasi (sama dengan detail Lead).
  const stats = [
    { label: "Total Aktivitas", value: sorted.length, icon: Layers3 as LucideIcon, colors: { text: "#1769FF", bg: "#EDF4FF" } },
    ...activityTypes.active.map((type) => ({
      label: type.name,
      value: sorted.filter((activity) => groupOf(activity.type) === type.name).length,
      icon: LEAD_LABEL_ICONS[type.icon] ?? Tag,
      colors: activityColor(type.color),
    })),
  ];

  const activeStages = stages.filter((stage) => stage.isActive).sort((a, b) => a.position - b.position);
  const source = activeStages.find((stage) => stage.id === deal.stageId);
  const stageBlocked = (stage: PipelineStage) => !source || !!dealStageBlockReason(deal, stage, activeStages);

  const activePayments = payments.filter((payment) => payment.status !== "CANCELLED");
  const paidTotal = activePayments.filter((payment) => payment.status === "PAID").reduce((sum, payment) => sum + payment.amount, 0);
  const nextPayment = activePayments
    .filter((payment) => payment.status === "PENDING")
    .sort((a, b) => +new Date(a.dueDate ?? a.createdAt) - +new Date(b.dueDate ?? b.createdAt))[0];
  const stageColor = resolvePipelineColor(deal.stage?.color || "#667085", "#667085");

  return (
    <div className="grid items-start gap-3 xl:grid-cols-12">
      <section className="rounded-lg border border-[#E4E7EC] bg-white p-4 xl:col-span-8">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#102A56]">
          <ClipboardList className="size-4 text-[#1769FF]" />
          Aktivitas Deal
        </h2>

        <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2">
          {stats.map(({ label, value, icon: Icon, colors }) => (
            <div key={label} className="flex min-h-[58px] items-center gap-2.5 rounded-md bg-[#F6F8FC] px-3 py-2">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md" style={{ color: colors.text, backgroundColor: colors.bg }}>
                <Icon className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs text-[#667085]">{label}</p>
                <p className="text-lg font-bold leading-6 text-[#102A56]">{value}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-5 mb-4 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#102A56]">Timeline Aktivitas</h3>
          <div className="flex items-center gap-2">
            <SearchableSelect
              value={filter === "all" ? undefined : filter}
              onChange={(next) => setFilter(next ?? "all")}
              placeholder="Semua Aktivitas"
              searchPlaceholder="Cari aktivitas..."
              options={[...new Set(sorted.map((activity) => groupOf(activity.type)))].map((label) => ({ value: label, label }))}
              triggerClassName="h-9 w-48 bg-white text-sm"
            />
            <Button size="sm" className="h-9 text-sm" onClick={onAddActivity}>
              <Plus className="size-3.5" />
              Tambah Aktivitas
            </Button>
          </div>
        </div>

        <ActivityTimelineTab activities={filtered} attachments={attachments} entityLabel="deal" showHeader={false} />
      </section>

      <aside className="space-y-4 xl:col-span-4">
        <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
          <PanelTitle icon={RefreshCw} title="Ubah Fase Deal" action={<InfoHint text="Pindahkan Deal ke fase lain. Fase yang memerlukan dokumen akan meminta bukti diunggah terlebih dahulu." />} />
          <div className="mb-3 flex items-center gap-2 text-sm">
            <span className="text-[#667085]">Fase Saat Ini</span>
            <span
              className="rounded-md px-2 py-0.5 text-xs font-semibold"
              style={{ color: pipelineTextColor(stageColor), backgroundColor: stageColor }}
            >
              {deal.stage?.name || "-"}
            </span>
          </div>
          <div className="grid grid-cols-[1fr_auto] gap-2.5">
            <SearchableSelect
              value={targetStageId || undefined}
              onChange={(next) => setTargetStageId(next ?? "")}
              placeholder="Pilih fase..."
              searchPlaceholder="Cari fase..."
              clearable={false}
              options={activeStages.filter((stage) => !stageBlocked(stage)).map((stage) => ({ value: stage.id, label: stage.name }))}
              triggerClassName="h-9 w-full bg-white text-sm"
            />
            <Button
              className="h-9 px-4 text-sm"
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

        <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
          <PanelTitle
            icon={CircleDollarSign}
            title="Pembayaran"
            action={
              <button type="button" onClick={onOpenOverview} className="text-xs font-semibold text-[#1769FF]">
                Lihat Semua
              </button>
            }
          />
          <div className="space-y-2 text-sm leading-5">
            <p className="flex justify-between gap-2 text-[#475467]">
              <span>Sudah dibayar</span>
              <span className="font-semibold text-[#102A56]">{formatRupiah(paidTotal)}</span>
            </p>
            {nextPayment ? (
              <div className="mt-3 rounded-lg bg-[#F6F8FC] p-3">
                <p className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#102A56]">{nextPayment.stageName}</span>
                  <span className="rounded-md bg-[#FFF6ED] px-2 py-0.5 text-xs font-semibold text-[#C4320A]">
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

        <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
          <PanelTitle
            icon={FileText}
            title="Catatan Singkat"
            action={
              <button type="button" onClick={onEditNote} className="flex items-center gap-1 text-xs font-semibold text-[#1769FF]">
                <Pencil className="size-3" />
                Edit
              </button>
            }
          />
          <p className="whitespace-pre-line text-sm leading-6 text-[#475467]">{latestNote || "Belum ada catatan."}</p>
        </section>
      </aside>
    </div>
  );
}
