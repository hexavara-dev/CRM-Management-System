"use client";

import { Button } from "@/components/ui/button";
import { useAuth } from "@/components/auth/auth-provider";
import { Calendar } from "@/components/ui/calendar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import type { PipelineStage } from "@/hooks/use-pipeline-stages";
import { pipelineTextColor, resolvePipelineColor } from "@/lib/pipeline-color";
import { useLeads } from "@/hooks/use-leads";
import { isLeadEvidenceGrandfathered } from "@/app/leads/components/lead-stage-evidence-dialog";
import api from "@/lib/api";
import { apiErrorMessage } from "@/lib/api-error";
import { hasPermission } from "@/lib/permissions";
import type { Activity, Attachment } from "@/lib/data";
import type { Lead } from "@/types/lead";
import {
  Check,
  CalendarDays,
  ClipboardList,
  Eye,
  FileText,
  Info,
  Layers3,
  Loader2,
  MapPin,
  Paperclip,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  UserRound,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ActivityTimelineTab } from "./activity-timeline-tab";

const formatDate = (value?: string) =>
  value
    ? new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(new Date(value))
    : "-";

const ACTIVITY_FILE_TYPES = ["image/jpeg", "image/png", "application/pdf"];
const ACTIVITY_FILE_MAX_BYTES = 10 * 1024 * 1024;

const formatFileSize = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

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
  return normalized === "note" ? "note" : "comment";
}

/** Label ringkas jenis aktivitas, dipakai juga oleh kolom "Aktivitas" di tab Documents. */
export function activityTypeLabel(type: string) {
  return activityPresentation(type).label;
}

function activityPresentation(type: string) {
  const normalized = type.toLowerCase();
  if (
    normalized.includes("visit") ||
    normalized.includes("survey") ||
    normalized.includes("meeting")
  ) {
    return {
      label: "Visit / Survey",
      icon: MapPin,
      iconClass: "bg-[#E8F8EE] text-[#16A34A]",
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
      iconClass: "bg-[#E9F2FF] text-[#1769FF]",
    };
  }
  return {
    label: normalized.includes("note") ? "Catatan" : type,
    icon: ClipboardList,
    iconClass: "bg-[#F2F4F7] text-[#475467]",
  };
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
  const [activityType, setActivityType] = useState("follow-up");
  const [activityDescription, setActivityDescription] = useState("");
  const [targetStageId, setTargetStageId] = useState("");
  const [pendingStage, setPendingStage] = useState<PipelineStage>();
  const [evidenceFiles, setEvidenceFiles] = useState<Record<string, File>>({});
  const [saving, setSaving] = useState(false);
  const [activityDate, setActivityDate] = useState<Date>(() => new Date());
  const [activityStageId, setActivityStageId] = useState("");
  const [activityFiles, setActivityFiles] = useState<File[]>([]);
  const activityFileInput = useRef<HTMLInputElement>(null);
  const [previewFile, setPreviewFile] = useState<{
    name: string;
    type: string;
    url: string;
  } | null>(null);
  const router = useRouter();
  const queryClient = useQueryClient();
  const { setLeadStage } = useLeads();
  const { user } = useAuth();
  const canUpdateLead = hasPermission(user, "leads.update");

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
          (activity) => activityTypeLabel(activity.activityType) === filter,
        );
  const count = (types: string[]) =>
    activities.filter((activity) =>
      types.some((type) => activity.activityType.toLowerCase().includes(type)),
    ).length;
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
  const requiredEvidence =
    pendingStage?.evidences.filter((item) => item.isRequired) ?? [];

  const resetActivityForm = () => {
    setActivityType("follow-up");
    setActivityDescription("");
    setActivityDate(new Date());
    setActivityStageId("");
    setActivityFiles([]);
  };

  const addActivityFiles = (incoming: FileList | File[] | null) => {
    if (!incoming) return;
    const accepted: File[] = [];
    for (const file of Array.from(incoming)) {
      if (!ACTIVITY_FILE_TYPES.includes(file.type)) {
        toast.error(`${file.name}: format file tidak didukung.`);
      } else if (file.size > ACTIVITY_FILE_MAX_BYTES) {
        toast.error(`${file.name}: ukuran file maksimal 10 MB.`);
      } else {
        accepted.push(file);
      }
    }
    if (accepted.length)
      setActivityFiles((current) => [...current, ...accepted]);
  };

  const previewActivityFile = (file: File) => {
    if (previewFile) URL.revokeObjectURL(previewFile.url);
    setPreviewFile({
      name: file.name,
      type: file.type,
      url: URL.createObjectURL(file),
    });
  };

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

  const submitActivity = async () => {
    if (!activityDescription.trim()) return;
    const selectedStage = activityStageId
      ? activeStages.find((item) => item.id === activityStageId)
      : undefined;
    if (selectedStage?.evidences.some((item) => item.isRequired) && !isLeadEvidenceGrandfathered(lead, selectedStage, activeStages)) {
      toast.error(
        `${selectedStage.name} membutuhkan evidence. Pindahkan fase lewat panel Fase di samping.`,
      );
      return;
    }
    setSaving(true);
    const uploadedIds: string[] = [];
    let createdActivityId: string | undefined;
    let uploading = false;
    try {
      const created = await onAddActivity({
        type: activityType,
        description: activityDescription.trim(),
        activityDate: activityDate.toISOString(),
      });
      createdActivityId = created?.id;
      uploading = true;
      for (const file of activityFiles) {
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
      if (selectedStage && selectedStage.id !== lead.stageId) {
        await setLeadStage({
          id: lead.id,
          stageName: selectedStage.name,
          evidenceAttachmentIds: [],
        });
        await queryClient.invalidateQueries({ queryKey: ["lead", lead.id] });
        toast.success(`Fase Lead diubah ke ${selectedStage.name}.`);
      }
      if (uploadedIds.length) {
        await queryClient.invalidateQueries({ queryKey: ["lead"] });
        toast.success(
          `${uploadedIds.length} dokumen ditambahkan ke tab Documents.`,
        );
      }
      resetActivityForm();
      setAddOpen(false);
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
    } finally {
      setSaving(false);
    }
  };

  const openNoteEditor = () => {
    setActivityType("note");
    setActivityDescription(latestNote?.content ?? "");
    setAddOpen(true);
  };

  const requestStageChange = () => {
    const stage = activeStages.find((item) => item.id === targetStageId);
    if (!stage || stage.id === lead.stageId) return;
    if (stage.evidences.some((item) => item.isRequired) && !isLeadEvidenceGrandfathered(lead, stage, activeStages)) {
      setEvidenceFiles({});
      setPendingStage(stage);
      return;
    }
    void changeStage(stage, []).catch(() => undefined);
  };

  const changeStage = async (stage: PipelineStage, attachmentIds: string[]) => {
    setSaving(true);
    try {
      await setLeadStage({
        id: lead.id,
        stageName: stage.name,
        evidenceAttachmentIds: attachmentIds,
      });
      toast.success(`Fase Lead diubah ke ${stage.name}.`);
      setTargetStageId("");
      setPendingStage(undefined);
      setEvidenceFiles({});
    } catch (error) {
      await Promise.all(
        attachmentIds.map((id) =>
          api.delete(`/api/attachment/${id}`).catch(() => undefined),
        ),
      );
      throw error;
    } finally {
      setSaving(false);
    }
  };

  const uploadEvidenceAndMove = async () => {
    if (
      !pendingStage ||
      requiredEvidence.some((item) => !evidenceFiles[item.id ?? item.name])
    )
      return;
    setSaving(true);
    const ids: string[] = [];
    try {
      for (const evidence of requiredEvidence) {
        const form = new FormData();
        form.append("document", evidenceFiles[evidence.id ?? evidence.name]);
        const response = await api.post<{ attachment: { id: string } }>(
          `/api/lead/${lead.id}/upload`,
          form,
        );
        ids.push(response.data.attachment.id);
      }
      await changeStage(pendingStage, ids);
    } catch (error) {
      await Promise.all(
        ids.map((id) =>
          api.delete(`/api/attachment/${id}`).catch(() => undefined),
        ),
      );
      toast.error(apiErrorMessage(error, "Gagal mengubah fase Lead."));
      setSaving(false);
    }
  };

  const stats = [
    {
      label: "Total Aktivitas",
      value: activities.length,
      icon: Layers3,
      tone: "bg-[#EDF4FF] text-[#1769FF]",
    },
    {
      label: "Follow Up (FU)",
      value: count(["follow", "call", "task"]),
      icon: Phone,
      tone: "bg-[#EDF2FF] text-[#4F46E5]",
    },
    {
      label: "Penawaran",
      value: count(["penawaran", "proposal", "quotation"]),
      icon: ClipboardList,
      tone: "bg-[#F3E8FF] text-[#9333EA]",
    },
    {
      label: "Visit / Survey",
      value:
        count(["visit", "survey", "meeting"]) + (lead.viewings?.length ?? 0),
      icon: MapPin,
      tone: "bg-[#E8F8EE] text-[#16A34A]",
    },
  ];

  const timelineActivities = useMemo<Activity[]>(
    () =>
      filtered.map((activity) => ({
        id: activity.id,
        type: timelineActivityType(activity.activityType),
        description: description(activity),
        entityType: "lead",
        entityId: lead.id,
        createdAt: activityEffectiveDate(activity),
      })),
    [filtered, lead.id],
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
              )?.activityType || "Aktivitas"
            }`
          : undefined,
      })),
    [lead.activities, lead.attachments, lead.id],
  );

  return (
    <div className="grid items-start gap-3 xl:grid-cols-12">
      <section className="rounded-lg border border-[#E4E7EC] bg-white p-3 xl:col-span-8">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#102A56]">
          <ClipboardList className="size-4 text-[#1769FF]" />
          Aktivitas Leads
        </h2>

        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {stats.map(({ label, value, icon: Icon, tone }) => (
            <div
              key={label}
              className="flex min-h-[58px] items-center gap-2.5 rounded-md bg-[#F6F8FC] px-3 py-2"
            >
              <span
                className={`flex size-8 shrink-0 items-center justify-center rounded-md ${tone}`}
              >
                <Icon className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[10px] text-[#667085]">{label}</p>
                <p className="text-base font-bold leading-5 text-[#102A56]">
                  {value}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-[#102A56]">
            Timeline Aktivitas
          </h3>
          <div className="flex items-center gap-2">
            <Select value={filter} onValueChange={setFilter}>
              <SelectTrigger className="h-8 w-36 text-[10px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Aktivitas</SelectItem>
                {[
                  ...new Set(
                    activities.map((item) =>
                      activityTypeLabel(item.activityType),
                    ),
                  ),
                ].map((label) => (
                  <SelectItem key={label} value={label}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {canUpdateLead && <Dialog
              open={addOpen}
              onOpenChange={(open) => {
                setAddOpen(open);
                if (!open) resetActivityForm();
              }}
            >
              <DialogTrigger asChild>
                <Button size="sm" className="h-8 text-[10px]">
                  <Plus className="size-3.5" />
                  Tambah Aktivitas
                </Button>
              </DialogTrigger>
              <DialogContent className="flex max-h-[94vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[560px]">
                <DialogHeader className="shrink-0 border-b px-6 py-3">
                  <DialogTitle className="flex items-center gap-2.5 text-base text-[#102A56]">
                    <CalendarDays className="size-5 text-[#1769FF]" />
                    Tambah Aktivitas
                  </DialogTitle>
                  <DialogDescription>
                    Catat interaksi atau perkembangan terbaru dengan Lead.
                  </DialogDescription>
                </DialogHeader>

                <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
                  <section>
                    <p className="mb-2 text-xs font-semibold text-[#102A56]">
                      Jenis Aktivitas <span className="text-red-500">*</span>
                    </p>
                    <div className="grid grid-cols-4 gap-2">
                      {[
                        {
                          value: "follow-up",
                          label: "Follow Up (FU)",
                          icon: Phone,
                        },
                        {
                          value: "penawaran",
                          label: "Penawaran",
                          icon: FileText,
                        },
                        {
                          value: "visit",
                          label: "Visit / Survey",
                          icon: MapPin,
                        },
                        {
                          value: "note",
                          label: "Catatan",
                          icon: ClipboardList,
                        },
                      ].map(({ value, label, icon: Icon }) => {
                        const selected = activityType === value;
                        return (
                          <button
                            key={value}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => setActivityType(value)}
                            className={`relative flex h-[72px] flex-col items-center justify-center gap-1.5 rounded-lg border px-2 text-center text-xs font-medium transition-colors ${
                              selected
                                ? "border-[#1769FF] bg-[#EFF6FF] text-[#1769FF]"
                                : "border-[#D9E2F2] bg-white text-[#344054] hover:bg-[#F8FAFC]"
                            }`}
                          >
                            {selected && (
                              <span className="absolute top-1.5 right-1.5 flex size-4 items-center justify-center rounded-full bg-[#1769FF] text-white">
                                <Check className="size-2.5" strokeWidth={3} />
                              </span>
                            )}
                            <Icon className="size-5" />
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  <div className="grid grid-cols-2 gap-4">
                    <section>
                      <p className="mb-2 text-xs font-semibold text-[#102A56]">
                        Tanggal Aktivitas{" "}
                        <span className="text-red-500">*</span>
                      </p>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            type="button"
                            variant="outline"
                            className="h-10 w-full justify-start gap-2 font-normal"
                          >
                            <CalendarDays className="size-4 text-[#667085]" />
                            {formatDate(activityDate.toISOString())}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <Calendar
                            mode="single"
                            selected={activityDate}
                            onSelect={(date) => date && setActivityDate(date)}
                            defaultMonth={activityDate}
                          />
                        </PopoverContent>
                      </Popover>
                    </section>

                    <section>
                      <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#102A56]">
                        Ubah Fase Leads
                        <span className="font-normal text-[#667085]">
                          (Opsional)
                        </span>
                        <Info className="size-3.5 text-[#1769FF]" />
                      </p>
                      <Select
                        value={activityStageId}
                        onValueChange={setActivityStageId}
                      >
                        <SelectTrigger className="h-10 w-full">
                          <SelectValue placeholder="Tetap di fase saat ini" />
                        </SelectTrigger>
                        <SelectContent>
                          {activeStages
                            .filter((stage) => stage.id !== lead.stageId)
                            .map((stage) => (
                              <SelectItem key={stage.id} value={stage.id}>
                                {stage.name}
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                      {activityStageId && (
                        <p className="mt-1 text-[10px] text-[#667085]">
                          {`${lead.stage?.name ?? "-"} → ${
                            activeStages.find(
                              (stage) => stage.id === activityStageId,
                            )?.name ?? ""
                          }`}
                        </p>
                      )}
                    </section>
                  </div>

                  <section>
                    <label
                      htmlFor="activity-detail"
                      className="mb-2 block text-xs font-semibold text-[#102A56]"
                    >
                      Detail Aktivitas <span className="text-red-500">*</span>
                    </label>
                    <Textarea
                      id="activity-detail"
                      value={activityDescription}
                      onChange={(event) =>
                        setActivityDescription(event.target.value)
                      }
                      placeholder="Tuliskan detail aktivitas..."
                      rows={3}
                      maxLength={500}
                    />
                    <p className="mt-1 text-right text-[10px] text-[#667085]">
                      {activityDescription.length} / 500
                    </p>
                  </section>

                  <section>
                    <p className="mb-2 text-xs font-semibold text-[#102A56]">
                      Evidence / Upload
                    </p>
                    <input
                      ref={activityFileInput}
                      type="file"
                      multiple
                      accept=".jpg,.jpeg,.png,.pdf"
                      className="hidden"
                      onChange={(event) => {
                        addActivityFiles(event.target.files);
                        event.target.value = "";
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => activityFileInput.current?.click()}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => {
                        event.preventDefault();
                        addActivityFiles(event.dataTransfer.files);
                      }}
                      className="flex w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-[#1769FF]/50 bg-[#F5F9FF] px-4 py-4 text-center transition-colors hover:bg-[#EFF6FF]"
                    >
                      <Upload className="size-6 text-[#1769FF]" />
                      <span className="text-xs font-semibold text-[#102A56]">
                        Klik untuk upload atau tarik file ke sini
                      </span>
                      <span className="text-[10px] text-[#667085]">
                        Unggah foto atau dokumen pendukung (JPG, PNG, PDF,
                        maksimal 10 MB)
                      </span>
                    </button>

                    {activityFiles.length > 0 && (
                      <ul className="mt-2 space-y-2">
                        {activityFiles.map((file, index) => (
                          <li
                            key={`${file.name}-${index}`}
                            className="flex items-center gap-3 rounded-md border border-[#E4E7EC] px-3 py-2"
                          >
                            <span
                              className={`flex size-8 shrink-0 items-center justify-center rounded ${
                                file.type === "application/pdf"
                                  ? "bg-[#FEE4E2] text-[#D92D20]"
                                  : "bg-[#EFF6FF] text-[#1769FF]"
                              }`}
                            >
                              {file.type === "application/pdf" ? (
                                <FileText className="size-4" />
                              ) : (
                                <Paperclip className="size-4" />
                              )}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-medium text-[#102A56]">
                                {file.name}
                              </p>
                              <p className="text-[10px] text-[#667085]">
                                {formatFileSize(file.size)}
                              </p>
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-7"
                              aria-label={`Lihat ${file.name}`}
                              onClick={() => previewActivityFile(file)}
                            >
                              <Eye className="size-4 text-[#344054]" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-7"
                              aria-label={`Hapus ${file.name}`}
                              onClick={() =>
                                setActivityFiles((current) =>
                                  current.filter(
                                    (_, itemIndex) => itemIndex !== index,
                                  ),
                                )
                              }
                            >
                              <Trash2 className="size-4 text-[#D92D20]" />
                            </Button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>

                <DialogFooter className="mx-0 mb-0 mt-auto shrink-0 border-t px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:justify-between sm:px-6">
                  <Button variant="outline" onClick={() => setAddOpen(false)}>
                    Batal
                  </Button>
                  <Button
                    disabled={saving || !activityDescription.trim()}
                    onClick={submitActivity}
                  >
                    {saving ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Plus className="size-4" />
                    )}
                    Simpan Aktivitas
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>}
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
              <DialogTitle className="truncate text-base text-[#102A56]">
                {previewFile?.name}
              </DialogTitle>
              <DialogDescription>
                Pratinjau evidence aktivitas
              </DialogDescription>
            </DialogHeader>
            <div className="flex min-h-0 flex-1 items-center justify-center bg-[#F6F8FC] p-4">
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

      <aside className="space-y-3 xl:col-span-4">
        {canUpdateLead && <section className="rounded-lg border border-[#E4E7EC] bg-white p-3">
          <PanelTitle
            icon={RefreshCw}
            title="Ubah Fase Leads"
            action={<Info className="size-3.5 text-[#1769FF]" />}
          />
          <div className="mb-2 flex items-center gap-2 text-[10px]">
            <span className="text-[#667085]">Fase Saat Ini</span>
            <BadgeLike
              label={lead.stage?.name || "-"}
              color={lead.stage?.color || "#667085"}
            />
          </div>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <Select value={targetStageId} onValueChange={setTargetStageId}>
              <SelectTrigger className="h-8 text-[10px]">
                <SelectValue placeholder="Pilih fase..." />
              </SelectTrigger>
              <SelectContent>
                {activeStages.map((stage) => (
                  <SelectItem
                    key={stage.id}
                    value={stage.id}
                    disabled={stage.id === lead.stageId}
                  >
                    {stage.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              className="h-8 px-3 text-[10px]"
              disabled={
                !targetStageId || targetStageId === lead.stageId || saving
              }
              onClick={requestStageChange}
            >
              Simpan
            </Button>
          </div>
        </section>}

        <section className="rounded-lg border border-[#E4E7EC] bg-white p-3">
          <PanelTitle
            icon={CalendarDays}
            title="Jadwal Visit"
            action={
              <button
                type="button"
                onClick={() => router.push("/viewings")}
                className="text-[9px] font-semibold text-[#1769FF]"
              >
                Lihat Semua
              </button>
            }
          />
          {nextVisit ? (
            <div className="text-[10px] leading-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-[#102A56]">
                  Visit Lokasi -{" "}
                  {nextVisit.location?.name || "Lokasi belum ditentukan"}
                </p>
                <span className="rounded bg-[#DDF8E4] px-1.5 py-0.5 text-[9px] font-semibold text-[#16803A]">
                  {nextVisit.status?.name || "Terjadwal"}
                </span>
              </div>
              <p className="mt-1 flex items-center gap-1 text-[#475467]">
                <CalendarDays className="size-3" />
                {formatDate(nextVisit.scheduledAt)}
              </p>
              <p className="flex items-center gap-1 text-[#475467]">
                <UserRound className="size-3" />
                {lead.customer.firstName} {lead.customer.lastName || ""} (1
                orang)
              </p>
            </div>
          ) : (
            <p className="text-[10px] text-[#667085]">
              Belum ada jadwal visit.
            </p>
          )}
        </section>

        <section className="rounded-lg border border-[#E4E7EC] bg-white p-3">
          <PanelTitle
            icon={FileText}
            title="Catatan Singkat"
            action={
              <button
                type="button"
                onClick={openNoteEditor}
                className="flex items-center gap-1 text-[9px] font-semibold text-[#1769FF]"
              >
                <Pencil className="size-3" />
                Edit
              </button>
            }
          />
          <p className="text-[10px] leading-4 text-[#475467]">
            {latestNote?.content || "Belum ada catatan."}
          </p>
        </section>
      </aside>

      <Dialog
        open={!!pendingStage}
        onOpenChange={(open) => !open && !saving && setPendingStage(undefined)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Evidence Wajib</DialogTitle>
            <DialogDescription>
              Lengkapi evidence sebelum berpindah ke {pendingStage?.name}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {requiredEvidence.map((evidence) => {
              const key = evidence.id ?? evidence.name;
              const accept = evidence.fileTypes
                .flatMap(
                  (type) =>
                    ({
                      PDF: [".pdf"],
                      DOC: [".doc", ".docx"],
                      IMAGE: [".jpg", ".jpeg", ".png", ".webp"],
                      SHEET: [".xls", ".xlsx"],
                    })[type],
                )
                .join(",");
              return (
                <label key={key} className="block rounded-lg border p-3">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <Paperclip className="size-4" />
                    {evidence.name}
                  </span>
                  <Input
                    type="file"
                    accept={accept}
                    className="mt-2"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file)
                        setEvidenceFiles((current) => ({
                          ...current,
                          [key]: file,
                        }));
                    }}
                  />
                </label>
              );
            })}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={saving}
              onClick={() => setPendingStage(undefined)}
            >
              Batal
            </Button>
            <Button
              disabled={
                saving ||
                requiredEvidence.some(
                  (item) => !evidenceFiles[item.id ?? item.name],
                )
              }
              onClick={uploadEvidenceAndMove}
            >
              {saving && <Loader2 className="size-4 animate-spin" />}
              Upload & Pindahkan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function BadgeLike({ label, color }: { label: string; color: string }) {
  const exactColor = resolvePipelineColor(color, "#667085");
  return (
    <span
      className="rounded px-1.5 py-0.5 text-[9px] font-semibold"
      style={{
        color: pipelineTextColor(exactColor),
        backgroundColor: exactColor,
      }}
    >
      {label}
    </span>
  );
}
