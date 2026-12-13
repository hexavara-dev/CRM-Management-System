import { formatViewingTimeRange, getViewingProjectName, getViewingSalesName } from "@/lib/viewing-display";
import { WhatsAppLink } from "@/components/ui/whatsapp-link";
import { Badge } from "@/components/ui/badge";
import type { PipelineStage } from "@/hooks/use-pipeline-stages";
import type { Lead } from "@/types/lead";
import { useState } from "react";
import {
  BadgeInfo,
  Building2,
  Cake,
  CalendarDays,
  FileText,
  Flag,
  Gauge,
  Home,
  ImageOff,
  KeyRound,
  Link2,
  Mail,
  MapPin,
  Megaphone,
  Phone,
  Tag,
  TrendingUp,
  UserRound,
  UsersRound,
} from "lucide-react";
import { InfoRow, SectionCard, SoftBadge, StageProgress } from "@/components/detail/detail-card";

const date = (value?: string) =>
  value
    ? new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(new Date(value))
    : "-";

const moneyFull = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});
const moneyShort = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  notation: "compact",
  maximumFractionDigits: 2,
});

const money = (value?: string | number) =>
  value === undefined || value === null ? (
    "-"
  ) : (
    <span title={moneyFull.format(Number(value))}>
      {moneyShort.format(Number(value))}
    </span>
  );

const PRIORITY = {
  LOW: { label: "Rendah", color: "#667085" },
  MEDIUM: { label: "Sedang", color: "#F79009" },
  HIGH: { label: "Tinggi", color: "#D92D20" },
} as const;

/** Foto tipe rumah; bila tidak ada atau gagal dimuat tampil placeholder broken. */
function SurveyTypeImage({ src, alt }: { src?: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={`Foto ${alt} tidak tersedia`}
        className="flex h-[110px] w-[160px] shrink-0 flex-col items-center justify-center gap-1 rounded-md border border-dashed border-neutral-border bg-neutral-surface text-ink-subtle"
      >
        <ImageOff className="size-6" />
        <span className="text-xs">Gambar tipe tidak tersedia</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      className="h-[110px] w-[160px] shrink-0 rounded-md object-cover"
    />
  );
}

function stageChangedAt(lead: Lead, stage: PipelineStage, index: number) {
  const change = lead.history?.find((entry) => {
    if (!entry.changes || typeof entry.changes !== "object") return false;
    const stageChange = (entry.changes as Record<string, unknown>).stageId;
    if (!stageChange || typeof stageChange !== "object") return false;
    return (stageChange as Record<string, unknown>).new === stage.id;
  });
  if (change) return change.createdAt;
  if (index === 0 || stage.id === lead.stageId) return lead.createdAt;
  return undefined;
}

function stageMessage(stage?: PipelineStage) {
  const normalized = stage?.name.toLowerCase() ?? "";
  if (normalized.includes("qualified")) {
    return {
      title: "Lead siap dikonversi ke Deals.",
      detail:
        "Calon customer sudah terverifikasi, memiliki minat dan kebutuhan yang jelas.",
    };
  }
  if (normalized.includes("converted")) {
    return {
      title: "Lead telah dikonversi ke Deals.",
      detail:
        "Proses penjualan dapat dilanjutkan melalui halaman Deals Management.",
    };
  }
  if (normalized.includes("disqualified")) {
    return {
      title: "Lead tidak dilanjutkan.",
      detail:
        stage?.description || "Lead berada pada tahap akhir Disqualified.",
    };
  }
  return {
    title: stage
      ? `Lead berada di tahap ${stage.name}.`
      : "Tahap Lead belum ditentukan.",
    detail:
      stage?.description ||
      "Pantau perkembangan Lead dan perbarui tahap sesuai hasil aktivitas terbaru.",
  };
}

function LeadStageProgress({
  lead,
  stages,
}: {
  lead: Lead;
  stages: PipelineStage[];
}) {
  const ordered = [...stages]
    .filter((stage) => stage.isActive)
    .sort((a, b) => a.position - b.position);
  const currentIndex = ordered.findIndex((stage) => stage.id === lead.stageId);
  const currentStage = currentIndex >= 0 ? ordered[currentIndex] : undefined;
  const message = stageMessage(currentStage);

  return (
    <StageProgress
      stages={ordered}
      currentIndex={currentIndex}
      dateOf={(stage, index) => {
        const changedAt = stageChangedAt(lead, stage as PipelineStage, index);
        return changedAt ? date(changedAt) : undefined;
      }}
      info={message}
      emptyText="Belum ada konfigurasi Pipeline Leads yang aktif."
    />
  );
}

/** Isian custom field dengan label dari versi template saat Lead dibuat. */
function customFieldRows(lead: Lead) {
  const values = lead.customValues ?? {};
  const fields = lead.formTemplateVersion?.fields ?? [];
  return Object.entries(values)
    .filter(([, value]) => value !== null && value !== undefined && value !== "")
    .map(([key, value]) => {
      const field = fields.find((item) => item.key === key && !item.standard);
      let text: string;
      if (Array.isArray(value)) text = value.join(", ");
      else if (typeof value === "boolean") text = value ? "Ya" : "Tidak";
      else if (field?.type === "CURRENCY" && typeof value === "number") text = moneyFull.format(value);
      else if (field?.type === "DATE" && typeof value === "string") text = date(value);
      else text = String(value);
      return { key, label: field?.label ?? key.replace(/_/g, " "), value: text };
    });
}

export function OverviewTab({
  lead,
  stages,
}: {
  lead: Lead;
  stages: PipelineStage[];
}) {
  const latestNoteActivity = [...(lead.activities ?? [])]
    .filter((activity) => activity.notes?.length)
    .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))[0];
  const latestNote = latestNoteActivity?.notes?.[0];
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const surveyViewing = [...(lead.viewings ?? [])]
    .filter((viewing) => new Date(viewing.scheduledAt) >= todayStart)
    .sort((a, b) => +new Date(a.scheduledAt) - +new Date(b.scheduledAt))[0];
  const typeImageUrl = lead.productVariant?.media?.[0]?.fileUrl;
  const priority = PRIORITY[lead.priority ?? "MEDIUM"];
  const customRows = customFieldRows(lead);

  const customerName = `${lead.customer.firstName} ${lead.customer.lastName || ""}`.trim();
  const gender =
    lead.customer.gender === "male" ? "Laki-laki" : lead.customer.gender === "female" ? "Perempuan" : undefined;

  return (
    <div className="grid items-start gap-3 xl:grid-cols-2">
      <div className="min-w-0 space-y-3">
        <SectionCard title="Informasi Lead" icon={BadgeInfo}>
          <div className="grid grid-cols-1 sm:grid-cols-2">
            <div className="flex flex-col gap-1 sm:pr-6">
              <InfoRow label="Fase Leads" icon={Flag}>
                {lead.stage ? <Badge colorHex={lead.stage.color}>{lead.stage.name}</Badge> : null}
              </InfoRow>
              <InfoRow label="Sumber Lead" icon={Link2}>{lead.source?.name}</InfoRow>
              <InfoRow label="Tanggal Lead" icon={CalendarDays}>{date(lead.createdAt)}</InfoRow>
              <InfoRow label="Assigned Sales" icon={UserRound}>{lead.assignedUser?.name}</InfoRow>
              <InfoRow label="Campaign" icon={Megaphone}>{lead.campaign?.name}</InfoRow>
            </div>
            <div className="flex flex-col gap-1 sm:border-l sm:border-neutral-border sm:pl-6">
              <InfoRow label="Interest Project" icon={Building2}>
                {lead.project?.name || lead.location?.name ? (
                  <SoftBadge tone="green">{lead.project?.name ?? lead.location?.name}</SoftBadge>
                ) : null}
              </InfoRow>
              <InfoRow label="Tipe Rumah" icon={Home}>{lead.productVariant?.name}</InfoRow>
              <InfoRow label="Rentang Budget" icon={Tag}>{lead.budget != null ? money(lead.budget) : null}</InfoRow>
              <InfoRow label="Prioritas" icon={Gauge}>
                <Badge colorHex={priority.color}>{priority.label}</Badge>
              </InfoRow>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Informasi Customer" icon={UserRound}>
          <div className="grid grid-cols-1 sm:grid-cols-2">
            <div className="flex flex-col gap-1 sm:pr-6">
              <InfoRow label="Nama" icon={UserRound}>{customerName}</InfoRow>
              <InfoRow label="No. HP" icon={Phone}>
                {lead.customer.phoneNumber ? <WhatsAppLink phone={lead.customer.phoneNumber} /> : null}
              </InfoRow>
              <InfoRow label="Email" icon={Mail}>{lead.customer.email}</InfoRow>
            </div>
            <div className="flex flex-col gap-1 sm:border-l sm:border-neutral-border sm:pl-6">
              <InfoRow label="Umur" icon={Cake}>{lead.customer.age != null ? `${lead.customer.age} tahun` : null}</InfoRow>
              <InfoRow label="Jenis Kelamin" icon={UsersRound}>{gender}</InfoRow>
              <InfoRow label="Alamat" icon={MapPin}>{lead.customer.location || lead.customer.organization?.location}</InfoRow>
            </div>
          </div>
        </SectionCard>

        {customRows.length > 0 && (
          <SectionCard title="Informasi Tambahan" icon={FileText}>
            <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
              {customRows.map((row) => (
                <InfoRow key={row.key} label={row.label}>{row.value}</InfoRow>
              ))}
            </div>
          </SectionCard>
        )}
      </div>

      <div className="min-w-0 space-y-3">
        <SectionCard title="Tahap Lead" icon={TrendingUp}>
          <LeadStageProgress lead={lead} stages={stages} />
        </SectionCard>

        {surveyViewing && (
          <SectionCard title="Informasi Survey" icon={MapPin}>
            <div className="flex items-start gap-5">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <InfoRow label="Status Survey" icon={BadgeInfo}>
                  <SoftBadge tone="green">{surveyViewing.status?.name || "Rencana Survey"}</SoftBadge>
                </InfoRow>
                <InfoRow label="Jadwal" icon={CalendarDays}>
                  {date(surveyViewing.scheduledAt)} · {formatViewingTimeRange(surveyViewing)}
                </InfoRow>
                <InfoRow label="Project" icon={Building2}>{getViewingProjectName(surveyViewing)}</InfoRow>
                <InfoRow label="Unit" icon={KeyRound}>
                  {surveyViewing.unit ? `${surveyViewing.unit.code}${surveyViewing.unit.name ? ` - ${surveyViewing.unit.name}` : ""}` : null}
                </InfoRow>
                <InfoRow label="Sales" icon={UserRound}>{getViewingSalesName(surveyViewing)}</InfoRow>
              </div>
              <SurveyTypeImage src={typeImageUrl} alt={lead.productVariant?.name ?? "Tipe"} />
            </div>
          </SectionCard>
        )}

        <SectionCard title="Catatan Terakhir" icon={FileText}>
          {latestNote ? (
            <div className="flex items-start gap-3 rounded-lg border border-neutral-border p-3 text-sm leading-6">
              <FileText className="mt-0.5 size-4 shrink-0 text-[#F79009]" />
              <p className="min-w-0 flex-1 whitespace-pre-line text-ink-secondary">{latestNote.content}</p>
              <p className="shrink-0 text-right text-xs text-ink-tertiary">
                {date(latestNoteActivity?.createdAt)}
                {latestNoteActivity?.actorId && <span className="block font-medium text-primary">Aktivitas Lead</span>}
              </p>
            </div>
          ) : (
            <p className="py-5 text-center text-xs text-ink-tertiary">Belum ada catatan.</p>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
