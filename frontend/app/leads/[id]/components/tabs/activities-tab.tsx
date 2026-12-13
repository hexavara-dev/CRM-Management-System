"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { PipelineStage } from "@/hooks/use-pipeline-stages";
import { pipelineTextColor, resolvePipelineColor } from "@/lib/pipeline-color";
import { useLeads } from "@/hooks/use-leads";
import { leadStageMoveState, useLeadStageMove } from "@/app/leads/components/use-lead-stage-move";
import api from "@/lib/api";
import { apiErrorMessage } from "@/lib/api-error";
import type { Activity, Attachment } from "@/lib/data";
import type { Lead } from "@/types/lead";
import {
  CalendarDays,
  ClipboardList,
  FileText,
  Info,
  Layers3,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Tag,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ActivityTimelineTab } from "./activity-timeline-tab";
import { ActivityFormDialog, type ActivityFormValues } from "@/components/activity/activity-form-dialog";
import { formatViewingTimeRange, getViewingProjectName, getViewingSalesName } from "@/lib/viewing-display";
import { LEAD_LABEL_ICONS } from "@/app/crm-configuration/leads-label/label-icons";
import { activityColor, type LeadActivityType, useLeadActivityTypeCatalog } from "@/hooks/use-lead-activity-types";

const formatDate = (value?: string) =>
  value
    ? new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(new Date(value))
    : "-";

/** Tanggal aktivitas yang dipilih user; data lama (tanpa activityDate) memakai waktu input. */
function activityEffectiveDate(activity: {
  activityDate?: string | null;
  createdAt: string;
}) {
  return new Date(activity.activityDate ?? activity.createdAt);
}

function description(activity: NonNullable<Lead["activities"]>[number]) {
  if (activity.notes?.[0]?.content) return activity.notes[0].content;
  if (activity.tasks?.[0])
    return activity.tasks[0].description || activity.tasks[0].title;
  if (activity.callLogs?.[0])
    return (
      activity.callLogs[0].description ||
      activity.callLogs[0].title ||
      "Panggilan dengan customer"
    );
  return activity.activityType;
}

function timelineActivityType(type: string): Activity["type"] {
  const normalized = type.toLowerCase().replaceAll("-", "_");
  if (normalized === "follow_up" || normalized === "task") return "follow_up";
  if (normalized.includes("call")) return "call";
  if (normalized.includes("email")) return "email";
  if (normalized.includes("visit") || normalized.includes("survey")) return "visit";
  if (normalized.includes("meeting")) return "meeting";
  if (normalized.includes("penawaran") || normalized.includes("proposal")) return "penawaran";
  if (normalized.includes("registration")) return "registration";
  if (normalized.includes("conversion")) return "conversion";
  if (normalized === "stage_changed" || normalized.startsWith("lost_")) return normalized as Activity["type"];
  return normalized === "note" ? "note" : "comment";
}

type ActivityTypeMap = Map<string, LeadActivityType>;

/** Label ringkas jenis aktivitas, dipakai juga oleh kolom "Aktivitas" di tab Documents. */
export function activityTypeLabel(type: string, types?: ActivityTypeMap) {
  return activityPresentation(type, types).label;
}

/**
 * Tampilan jenis aktivitas. Aktivitas baru menyimpan ID dari konfigurasi Leads Activity;
 * data lama dan aktivitas sistem (stage_changed, registration, ...) memakai pemetaan bawaan.
 */
function activityPresentation(type: string, types?: ActivityTypeMap): {
  label: string;
  icon: LucideIcon;
  iconClass: string;
  colors?: { text: string; bg: string };
} {
  const configured = types?.get(type);
  if (configured) {
    return {
      label: configured.name,
      icon: LEAD_LABEL_ICONS[configured.icon] ?? Tag,
      iconClass: "",
      colors: activityColor(configured.color),
    };
  }
  const normalized = type.toLowerCase();
  if (
    normalized.includes("visit") ||
    normalized.includes("survey") ||
    normalized.includes("meeting")
  ) {
    return {
      label: "Visit / Survey",
      icon: MapPin,
      iconClass: "bg-success-bg text-success",
    };
  }
  if (
    normalized.includes("penawaran") ||
    normalized.includes("proposal") ||
    normalized.includes("quotation")
  ) {
    return {
      label: "Penawaran",
      icon: FileText,
      iconClass: "bg-[#F3E8FF] text-[#9333EA]",
    };
  }
  if (
    normalized.includes("call") ||
    normalized.includes("follow") ||
    normalized.includes("task")
  ) {
    return {
      label: "Follow Up (FU)",
      icon: Phone,
      iconClass: "bg-primary-surface text-primary",
    };
  }
  const known: Record<string, string> = {
    registration: "Registrasi",
    stage_changed: "Perubahan Fase",
    conversion: "Konversi Lead",
    archive: "Arsip",
  };
  return {
    label: normalized.includes("note") ? "Catatan" : known[normalized] ?? type.replaceAll("_", " "),
    icon: ClipboardList,
    iconClass: "bg-neutral-focus text-ink-secondary",
  };
}

/** Ikon info yang menampilkan penjelasan saat di-hover, di-fokus, atau diklik. */
export function InfoHint({ text }: { text: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label="Informasi"
          className="inline-flex size-5 cursor-help items-center justify-center rounded-full text-primary transition-colors hover:bg-primary-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1769FF]/40"
        >
          <Info className="size-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-64 text-xs leading-5">
        {text}
      </TooltipContent>
    </Tooltip>
  );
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
      <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
        <Icon className="size-4 text-primary" />
        {title}
      </h3>
      {action}
    </div>
  );
}

export function ActivitiesTab({
  lead,
  stages,
  onAddActivity,
}: {
  lead: Lead;
  stages: PipelineStage[];
  onAddActivity: (data: {
    type: string;
    description: string;
    activityDate: string;
  }) => Promise<{ id?: string } | void>;
}) {
  const [filter, setFilter] = useState("all");
  const [addOpen, setAddOpen] = useState(false);
  // Nilai awal dialog (mis. "Edit Catatan" mengisi jenis Catatan + isi catatan terakhir).
  const [addSeed, setAddSeed] = useState<{ typeId?: string; description?: string }>({});
  const activityTypes = useLeadActivityTypeCatalog();
  const [targetStageId, setTargetStageId] = useState("");
  const [saving, setSaving] = useState(false);
  const [previewFile, setPreviewFile] = useState<{
    name: string;
    type: string;
    url: string;
  } | null>(null);
  const router = useRouter();
  const queryClient = useQueryClient();
  const { transitionLeadStage, transitionLeadStageWithViewing, isTransitioningStage } = useLeads();
  const stageMove = useLeadStageMove({
    stages: stages.filter((stage) => stage.isActive),
    transitionLeadStage,
    transitionLeadStageWithViewing,
    saving: isTransitioningStage,
  });

  const activities = useMemo(
    () =>
      [...(lead.activities ?? [])].sort(
        (a, b) => +activityEffectiveDate(b) - +activityEffectiveDate(a),
      ),
    [lead.activities],
  );
  const filtered =
    filter === "all"
      ? activities
      : activities.filter(
          (activity) => activityTypeLabel(activity.activityType, activityTypes.byId) === filter,
        );
  const viewingsByDate = [...(lead.viewings ?? [])].sort(
    (a, b) => +new Date(a.scheduledAt) - +new Date(b.scheduledAt),
  );
  const nextVisit =
    viewingsByDate.find(
      (viewing) => +new Date(viewing.scheduledAt) >= Date.now(),
    ) ?? viewingsByDate[viewingsByDate.length - 1];
  const latestNoteActivity = activities.find(
    (activity) => activity.notes?.length,
  );
  const latestNote = latestNoteActivity?.notes?.[0];
  const activeStages = stages
    .filter((stage) => stage.isActive)
    .sort((a, b) => a.position - b.position);
  const stageState = (stage: PipelineStage) =>
    leadStageMoveState(lead, stage, activeStages);

  const previewActivityAttachment = async (attachment: NonNullable<Lead["attachments"]>[number]) => {
    try {
      if (previewFile) URL.revokeObjectURL(previewFile.url);
      const response = await api.get<Blob>(attachment.fileUrl, {
        responseType: "blob",
      });
      setPreviewFile({
        name: attachment.fileName || attachment.name || "Dokumen aktivitas",
        type: attachment.fileType || response.data.type || "application/octet-stream",
        url: URL.createObjectURL(response.data),
      });
    } catch (error) {
      toast.error(apiErrorMessage(error, "File aktivitas tidak dapat dimuat."));
    }
  };

  const closeFilePreview = () => {
    if (previewFile) URL.revokeObjectURL(previewFile.url);
    setPreviewFile(null);
  };

  const submitActivity = async (values: ActivityFormValues) => {
    const selectedStage = values.stageId
      ? activeStages.find((item) => item.id === values.stageId)
      : undefined;
    setSaving(true);
    const uploadedIds: string[] = [];
    let createdActivityId: string | undefined;
    let uploading = false;
    try {
      const created = await onAddActivity({
        type: values.typeId,
        description: values.description,
        activityDate: values.activityDate.toISOString(),
      });
      createdActivityId = created?.id;
      uploading = true;
      for (const file of values.files) {
        const form = new FormData();
        form.append("name", file.name);
        if (createdActivityId) form.append("activityId", createdActivityId);
        form.append("document", file);
        const response = await api.post<{ attachment?: { id: string } }>(
          `/api/lead/${lead.id}/upload`,
          form,
        );
        if (response.data.attachment?.id) {
          uploadedIds.push(response.data.attachment.id);
        }
      }
      if (uploadedIds.length) {
        await queryClient.invalidateQueries({ queryKey: ["lead"] });
        toast.success(
          `${uploadedIds.length} dokumen ditambahkan ke tab Documents.`,
        );
      }
      // Pindah fase memakai alur yang sama dengan Pipeline (evidence & jadwal survey).
      if (selectedStage && selectedStage.id !== lead.stageId) {
        void stageMove.requestMove(lead, selectedStage);
      }
      return true;
    } catch (error) {
      await Promise.all(
        uploadedIds.map((id) =>
          api.delete(`/api/attachment/${id}`).catch(() => undefined),
        ),
      );
      if (uploading) {
        if (createdActivityId) {
          await api
            .delete(`/api/leadactivity/${createdActivityId}`)
            .catch(() => undefined);
        }
        await queryClient.invalidateQueries({ queryKey: ["lead"] });
        toast.error(
          apiErrorMessage(
            error,
            "Gagal mengunggah dokumen. Aktivitas dibatalkan.",
          ),
        );
      }
      return false;
    } finally {
      setSaving(false);
    }
  };

  const openNoteEditor = () => {
    setAddSeed({
      typeId: activityTypes.active.find((type) => /catatan|note/i.test(type.name))?.id,
      description: latestNote?.content ?? "",
    });
    setAddOpen(true);
  };

  const requestStageChange = () => {
    const stage = activeStages.find((item) => item.id === targetStageId);
    if (!stage || stage.id === lead.stageId) return;
    setTargetStageId("");
    void stageMove.requestMove(lead, stage);
  };

  // Kartu statistik: total + setiap jenis aktivitas aktif dari konfigurasi (urut sesuai konfigurasi).
  const stats = [
    {
      label: "Total Aktivitas",
      value: activities.length,
      icon: Layers3 as LucideIcon,
      colors: { text: "#1769FF", bg: "#EDF4FF" },
    },
    ...activityTypes.active.map((type) => ({
      label: type.name,
      value:
        activities.filter((activity) => activityTypeLabel(activity.activityType, activityTypes.byId) === type.name).length +
        (/visit|survey/i.test(type.name) ? (lead.viewings?.length ?? 0) : 0),
      icon: LEAD_LABEL_ICONS[type.icon] ?? Tag,
      colors: activityColor(type.color),
    })),
  ];

  const timelineActivities = useMemo<Activity[]>(
    () =>
      filtered.map((activity) => ({
        id: activity.id,
        type: timelineActivityType(activity.activityType),
        display: (() => {
          const configured = activityTypes.byId.get(activity.activityType);
          if (!configured) return undefined;
          const colors = activityColor(configured.color);
          return { label: configured.name, Icon: LEAD_LABEL_ICONS[configured.icon] ?? Tag, color: colors.text, bg: colors.bg };
        })(),
        description: description(activity),
        entityType: "lead",
        entityId: lead.id,
        createdAt: activityEffectiveDate(activity),
      })),
    [filtered, lead.id, activityTypes.byId],
  );

  const timelineAttachments = useMemo<Attachment[]>(
    () =>
      (lead.attachments ?? []).map((attachment) => ({
        id: attachment.id,
        entityType: "lead",
        entityId: lead.id,
        name:
          [attachment.documentName, attachment.fileName || attachment.name]
            .filter(Boolean)
            .join(" - ") || "Dokumen aktivitas",
        fileUrl: attachment.fileUrl,
        fileType: attachment.fileType || "application/octet-stream",
        fileSize: attachment.fileSize || 0,
        uploadedAt: new Date(attachment.createdAt),
        uploadedByName: attachment.uploadedBy?.name || undefined,
        leadActivityId: attachment.leadActivityId || undefined,
        activityLabel: attachment.leadActivityId
          ? `Aktivitas Lead · ${
              lead.activities?.find(
                (activity) => activity.id === attachment.leadActivityId,
              )?.activityType
                ? activityTypeLabel(
                    lead.activities.find((activity) => activity.id === attachment.leadActivityId)!.activityType,
                    activityTypes.byId,
                  )
                : "Aktivitas"
            }`
          : undefined,
      })),
    [lead.activities, lead.attachments, lead.id, activityTypes.byId],
  );

  return (
    <div className="grid items-start gap-3 xl:grid-cols-12">
      <section className="rounded-lg border border-neutral-border bg-white p-3 xl:col-span-8">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-ink">
          <ClipboardList className="size-4 text-primary" />
          Aktivitas Leads
        </h2>

        <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2">
          {stats.map(({ label, value, icon: Icon, colors }) => (
            <div
              key={label}
              className="flex min-h-[58px] items-center gap-2.5 rounded-md bg-neutral-surface px-3 py-2"
            >
              <span
                className="flex size-8 shrink-0 items-center justify-center rounded-md"
                style={{ color: colors.text, backgroundColor: colors.bg }}
              >
                <Icon className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs text-ink-tertiary">{label}</p>
                <p className="text-lg font-bold leading-6 text-ink">
                  {value}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-5 mb-4 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-ink">
            Timeline Aktivitas
          </h3>
          <div className="flex items-center gap-2">
            <SearchableSelect
              value={filter === "all" ? undefined : filter}
              onChange={(next) => setFilter(next ?? "all")}
              placeholder="Semua Aktivitas"
              searchPlaceholder="Cari aktivitas..."
              options={[...new Set(activities.map((item) => activityTypeLabel(item.activityType, activityTypes.byId)))].map((label) => ({ value: label, label }))}
              triggerClassName="h-9 w-48 bg-white text-sm"
            />

            <Button
              size="sm"
              className="h-9 text-sm"
              onClick={() => {
                setAddSeed({});
                setAddOpen(true);
              }}
            >
              <Plus className="size-3.5" />
              Tambah Aktivitas
            </Button>
            <ActivityFormDialog
              open={addOpen}
              onOpenChange={setAddOpen}
              subtitle="Catat interaksi atau perkembangan terbaru dengan Lead."
              stageLabel="Ubah Fase Leads"
              stageHint="Opsional. Pilih fase tujuan bila aktivitas ini membuat Lead pindah fase. Fase yang memerlukan dokumen akan meminta bukti diunggah terlebih dahulu."
              stageOptions={activeStages
                .filter((stage) => {
                  const state = stageState(stage);
                  return state === "allowed" || state === "evidence";
                })
                .map((stage) => ({ value: stage.id, label: stage.name }))}
              currentStageName={lead.stage?.name}
              initialTypeId={addSeed.typeId}
              initialDescription={addSeed.description}
              saving={saving}
              onSubmit={submitActivity}
            />
          </div>
        </div>

        <Dialog
          open={previewFile !== null}
          onOpenChange={(open) => {
            if (!open) closeFilePreview();
          }}
        >
          <DialogContent className="flex h-[85vh] flex-col gap-0 p-0 sm:max-w-4xl">
            <DialogHeader className="border-b px-6 py-4">
              <DialogTitle className="truncate text-base text-ink">
                {previewFile?.name}
              </DialogTitle>
              <DialogDescription>
                Pratinjau evidence aktivitas
              </DialogDescription>
            </DialogHeader>
            <div className="flex min-h-0 flex-1 items-center justify-center bg-neutral-surface p-4">
              {previewFile?.type === "application/pdf" ? (
                <iframe
                  title={previewFile.name}
                  src={previewFile.url}
                  className="size-full rounded-md bg-white"
                />
              ) : previewFile ? (
                <img
                  src={previewFile.url}
                  alt={previewFile.name}
                  className="max-h-full max-w-full object-contain"
                />
              ) : null}
            </div>
          </DialogContent>
        </Dialog>

        <ActivityTimelineTab
          activities={timelineActivities}
          attachments={timelineAttachments}
          entityLabel="lead"
          showHeader={false}
        />
      </section>

      <aside className="space-y-4 xl:col-span-4">
        <section className="rounded-xl border border-neutral-border bg-white p-5">
          <PanelTitle
            icon={RefreshCw}
            title="Ubah Fase Leads"
            action={<InfoHint text="Pindahkan Lead ke fase lain. Hanya fase yang boleh dituju yang ditampilkan; fase yang memerlukan dokumen akan meminta bukti diunggah terlebih dahulu." />}
          />
          <div className="mb-3 flex items-center gap-2 text-sm">
            <span className="text-ink-tertiary">Fase Saat Ini</span>
            <BadgeLike
              label={lead.stage?.name || "-"}
              color={lead.stage?.color || "#667085"}
            />
          </div>
          <div className="grid grid-cols-[1fr_auto] gap-2.5">
            <SearchableSelect
              value={targetStageId || undefined}
              onChange={(next) => setTargetStageId(next ?? "")}
              placeholder="Pilih fase..."
              searchPlaceholder="Cari fase..."
              clearable={false}
              options={activeStages
                .filter((stage) => stageState(stage) && stageState(stage) !== "blocked")
                .map((stage) => ({ value: stage.id, label: stage.name }))}
              triggerClassName="h-9 w-full bg-white text-sm"
            />
            <Button
              className="h-9 px-4 text-sm"
              disabled={
                !targetStageId || targetStageId === lead.stageId || saving || isTransitioningStage
              }
              onClick={requestStageChange}
            >
              Simpan
            </Button>
          </div>
        </section>

        <section className="rounded-xl border border-neutral-border bg-white p-5">
          <PanelTitle
            icon={CalendarDays}
            title="Jadwal Visit"
            action={
              <button
                type="button"
                onClick={() => router.push("/viewings")}
                className="text-xs font-semibold text-primary"
              >
                Lihat Semua
              </button>
            }
          />
          {nextVisit ? (
            <div className="space-y-3 text-sm">
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 font-semibold leading-5 text-ink">
                  {getViewingProjectName(nextVisit)}
                  {nextVisit.unit?.code && <span className="mt-1 block text-xs font-medium text-ink-tertiary">Unit {nextVisit.unit.code}</span>}
                </p>
                <span className="shrink-0 rounded-md bg-success-bg px-2 py-0.5 text-xs font-semibold text-success">
                  {nextVisit.status?.name || "Terjadwal"}
                </span>
              </div>
              <div className="space-y-2 border-t border-dashed border-neutral-border pt-3 text-ink-secondary">
                <p className="flex items-center gap-2">
                  <CalendarDays className="size-4 text-ink-subtle" />
                  {formatDate(nextVisit.scheduledAt)} · {formatViewingTimeRange(nextVisit)}
                </p>
                <p className="flex items-center gap-2">
                  <UserRound className="size-4 text-ink-subtle" />
                  {getViewingSalesName(nextVisit)}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-ink-tertiary">
              Belum ada jadwal visit.
            </p>
          )}
        </section>

        <section className="rounded-xl border border-neutral-border bg-white p-5">
          <PanelTitle
            icon={FileText}
            title="Catatan Singkat"
            action={
              <button
                type="button"
                onClick={openNoteEditor}
                className="flex items-center gap-1 text-xs font-semibold text-primary"
              >
                <Pencil className="size-3" />
                Edit
              </button>
            }
          />
          <p className="text-sm leading-6 text-ink-secondary">
            {latestNote?.content || "Belum ada catatan."}
          </p>
        </section>
      </aside>

      {stageMove.dialogs}
    </div>
  );
}

function BadgeLike({ label, color }: { label: string; color: string }) {
  const exactColor = resolvePipelineColor(color, "#667085");
  return (
    <span
      className="rounded-md px-2 py-0.5 text-xs font-semibold"
      style={{
        color: pipelineTextColor(exactColor),
        backgroundColor: exactColor,
      }}
    >
      {label}
    </span>
  );
}
