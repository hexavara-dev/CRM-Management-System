"use client";

import { AppSidebar } from "@/components/Sidebar";
import { useAuth } from "@/components/auth/auth-provider";
import { hasPermission } from "@/lib/permissions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Textarea } from "@/components/ui/textarea";
import { useActivities } from "@/hooks/use-activities";
import { useDealDetailWorkflow } from "@/hooks/use-deal-detail-workflow";
import { useDealDetail, useDealUnits, useDeals } from "@/hooks/use-deals";
import { useFinancingBanks } from "@/hooks/use-financing-banks";
import { usePipelineStages, type PipelineStage } from "@/hooks/use-pipeline-stages";
import { useAllProjects } from "@/hooks/use-projects";
import { useUsers } from "@/hooks/use-users";
import type { Activity, Attachment } from "@/lib/data";
import type {
  AttachmentRecord,
  DealActivity,
} from "@/types/activity";
import type { DealPaymentMethod, DealPaymentStatus, DealPaymentType } from "@/types/deal";
import { Check, Info, Loader2, ShieldCheck, Tag, TriangleAlert, X } from "lucide-react";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { DealHeader } from "./components/deal-header";
import { DealOverview } from "./components/deal-overview";
import { DealActivitiesTab } from "./components/deal-activities-tab";
import { DealSummary } from "./components/deal-summary";
import { LEAD_LABEL_ICONS } from "@/app/crm-configuration/leads-label/label-icons";
import { activityColor, useLeadActivityTypeCatalog } from "@/hooks/use-lead-activity-types";
import { DealTabs } from "./components/deal-tabs";
import { dealStageBlockReason } from "../components/deal-stage-rules";
import { ActivityFormDialog, type ActivityFormValues } from "@/components/activity/activity-form-dialog";
import api from "@/lib/api";
import { apiErrorMessage } from "@/lib/api-error";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { applicableDealEvidences, DealStageEvidenceDialog, isDealEvidenceGrandfathered } from "../components/deal-stage-evidence-dialog";

const inputClass = "h-9";
const selectClass =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";

export default function DealDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const canApproveLost = hasPermission(user, "deals.approve");
  const { data: deal, isLoading, isError } = useDealDetail(params.id);
  const { updateDeal, isUpdating, transitionDealStage, isTransitioning } = useDeals({}, false);
  const stagesQuery = usePipelineStages("deal");
  const stages = stagesQuery.data ?? [];
  const { data: projects } = useAllProjects();
  const { users } = useUsers();
  const { data: banks = [] } = useFinancingBanks(true);
  const { createLeadActivity, isCreatingActivity } = useActivities();
  const workflow = useDealDetailWorkflow(params.id);

  const [lostOpen, setLostOpen] = useState(false);
  const [lostReason, setLostReason] = useState("");
  const [chronology, setChronology] = useState("");
  const [reviewNotes, setReviewNotes] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [editAmount, setEditAmount] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editProjectId, setEditProjectId] = useState("");
  const [editUnitId, setEditUnitId] = useState("");
  const [editPaymentMethod, setEditPaymentMethod] =
    useState<DealPaymentMethod>("CASH");
  const [editBankId, setEditBankId] = useState("");
  const [editClosingDate, setEditClosingDate] = useState("");
  const [editAssignedUserId, setEditAssignedUserId] = useState("");
  const [stageOpen, setStageOpen] = useState(false);
  const [selectedStageId, setSelectedStageId] = useState("");
  const [pendingEvidenceStage, setPendingEvidenceStage] = useState<PipelineStage | null>(null);
  const [activityOpen, setActivityOpen] = useState(false);
  const activityTypes = useLeadActivityTypeCatalog();
  // Nilai awal dialog aktivitas (mis. "Edit Catatan").
  const [activitySeed, setActivitySeed] = useState<{ typeId?: string; description?: string }>({});
  const [savingActivity, setSavingActivity] = useState(false);
  const queryClient = useQueryClient();

  const editRequested = searchParams.get("edit") === "1";
  const editUnitsQuery = useDealUnits(editProjectId);
  const editNeedsBank = editPaymentMethod !== "CASH";
  const editIsValid =
    Number(editAmount) >= 0 &&
    !!editUnitId &&
    !!editAssignedUserId &&
    (!editNeedsBank || !!editBankId) &&
    (!deal?.expectedClosingDate || !!editClosingDate);

  const populateEditForm = () => {
    setEditAmount(String(deal?.amount ?? deal?.expectedAmount ?? ""));
    setEditNotes(deal?.notes || "");
    setEditProjectId(deal?.unit?.variant.product.id || "");
    setEditUnitId(deal?.unitId || "");
    setEditPaymentMethod(deal?.paymentMethod || "CASH");
    setEditBankId(deal?.financingBankId || "");
    setEditClosingDate(deal?.expectedClosingDate?.slice(0, 10) ?? "");
    setEditAssignedUserId(deal?.assignedUserId || "");
  };

  useEffect(() => {
    if (!deal || !editRequested || editOpen) return;
    populateEditForm();
    setEditOpen(true);
  }, [deal, editOpen, editRequested]);

  const mapped = useMemo(() => {
    if (!deal)
      return {
        activities: [] as Activity[],
        attachments: [] as Attachment[],
        latestNote: undefined as string | undefined,
      };
    const dealActivities = deal.activities ?? [];
    const activities: Activity[] = dealActivities.map(
      (activity: DealActivity) => ({
        id: activity.id,
        type: activity.activityType as Activity["type"],
        display: (() => {
          const configured = activityTypes.byId.get(activity.activityType);
          if (!configured) return undefined;
          const colors = activityColor(configured.color);
          return { label: configured.name, Icon: LEAD_LABEL_ICONS[configured.icon] ?? Tag, color: colors.text, bg: colors.bg };
        })(),
        description:
          activity.notes?.[0]?.content ||
          activity.tasks?.[0]?.title ||
          activity.callLogs?.[0]?.description ||
          activity.activityType.replaceAll("_", " "),
        entityType: "deal",
        entityId: deal.id,
        // Tanggal pilihan user; aktivitas lama memakai waktu input.
        createdAt: new Date(activity.activityDate ?? activity.createdAt),
      }),
    );
    const latestNote = [...dealActivities]
      .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
      .find(
        (activity) =>
          (activity.activityType === "note" || /catatan|note/i.test(activityTypes.byId.get(activity.activityType)?.name ?? "")) &&
          activity.notes?.[0]?.content,
      )
      ?.notes?.[0]?.content;
    const attachments: Attachment[] = (deal.attachments ?? []).map(
      (attachment: AttachmentRecord) => ({
        id: attachment.id,
        entityType: "deal" as const,
        entityId: deal.id,
        name:
          [attachment.documentName, attachment.fileName || attachment.name]
            .filter(Boolean)
            .join(" - ") || "Dokumen",
        fileUrl: attachment.fileUrl,
        fileType: attachment.fileType || "application/octet-stream",
        fileSize: attachment.fileSize || 0,
        uploadedAt: new Date(attachment.createdAt),
        uploadedByName: attachment.uploadedBy?.name || undefined,
        leadActivityId: attachment.leadActivityId || undefined,
        dealActivityId: attachment.dealActivityId || undefined,
        activityLabel: attachment.leadActivityId
          ? `Riwayat Lead · ${
              (() => {
                const type = dealActivities.find((activity) => activity.id === attachment.leadActivityId)?.activityType;
                return type ? activityTypes.byId.get(type)?.name ?? type.replaceAll("_", " ") : undefined;
              })() ||
              "Aktivitas"
            }`
          : undefined,
      }),
    );
    return { activities, attachments, latestNote };
  }, [deal, activityTypes.byId]);

  if (isLoading || stagesQuery.isLoading) {
    return (
      <PageShell>
        <div className="flex h-full items-center justify-center gap-2 text-sm text-ink-tertiary">
          <Loader2 className="size-4 animate-spin" /> Memuat Detail Deal...
        </div>
      </PageShell>
    );
  }
  if (isError || !deal) {
    return (
      <PageShell>
        <div className="flex h-full items-center justify-center text-sm text-ink-tertiary">
          Detail Deal tidak ditemukan.
        </div>
      </PageShell>
    );
  }

  const pendingLost = workflow.lostRequests.find(
    (request) => request.status === "PENDING",
  );
  const openEdit = () => {
    populateEditForm();
    setEditOpen(true);
  };

  const setEditDialogOpen = (open: boolean) => {
    setEditOpen(open);
    if (!open && editRequested) {
      router.replace(`/deals/${deal.id}`, { scroll: false });
    }
  };

  const saveEdit = async () => {
    await updateDeal({
      id: deal.id,
      data: {
        expectedAmount: Number(editAmount || 0),
        amount: Number(editAmount || 0),
        notes: editNotes || null,
        unitId: editUnitId,
        paymentMethod: editPaymentMethod,
        financingBankId: editNeedsBank ? editBankId : null,
        // Hanya dikirim bila berubah agar riwayat tidak mencatat perubahan palsu.
        ...(editClosingDate &&
        editClosingDate !== deal.expectedClosingDate?.slice(0, 10)
          ? { expectedClosingDate: editClosingDate }
          : {}),
        assignedUserId: editAssignedUserId,
      },
    });
    setEditDialogOpen(false);
  };

  const saveStage = () => requestStage(selectedStageId);

  const requestStage = async (targetStageId: string) => {
    if (!targetStageId || !deal.stageId) return;
    const source = stages.find((stage) => stage.id === deal.stageId);
    const target = stages.find((stage) => stage.id === targetStageId);
    if (!source || !target || source.id === target.id) {
      setStageOpen(false);
      return;
    }
    const blocked = dealStageBlockReason(deal, target, stages);
    if (blocked) {
      toast.error(blocked);
      setStageOpen(false);
      return;
    }
    const forward = target.position > source.position;
    if (forward && !isDealEvidenceGrandfathered(deal, target, stages) && applicableDealEvidences(target, deal).length > 0) {
      setStageOpen(false);
      setPendingEvidenceStage(target);
      return;
    }
    try {
      await transitionDealStage({ id: deal.id, targetStageId: target.id, expectedSourceStageId: deal.stageId });
      setStageOpen(false);
    } catch {
      // Toast ditangani mutation.
    }
  };

  /** Sama dengan alur detail Lead: simpan aktivitas, unggah evidence, lalu opsional pindah fase. */
  const saveActivity = async (values: ActivityFormValues) => {
    setSavingActivity(true);
    const uploadedIds: string[] = [];
    let createdId: string | undefined;
    let uploading = false;
    try {
      const created = await createLeadActivity({
        dealId: deal.id,
        activityType: values.typeId,
        activityDate: values.activityDate.toISOString(),
        notes: { create: { title: values.typeName, content: values.description } },
      });
      createdId = created?.id;
      uploading = true;
      for (const file of values.files) {
        const form = new FormData();
        form.append("name", file.name);
        if (createdId) form.append("activityId", createdId);
        form.append("document", file);
        const response = await api.post<{ attachment?: { id: string } }>(`/api/deal/${deal.id}/upload`, form);
        if (response.data.attachment?.id) uploadedIds.push(response.data.attachment.id);
      }
      if (uploadedIds.length) {
        await queryClient.invalidateQueries({ queryKey: ["deal", deal.id] });
        toast.success(`${uploadedIds.length} dokumen ditambahkan ke tab Documents.`);
      }
      if (values.stageId && values.stageId !== deal.stageId) void requestStage(values.stageId);
      return true;
    } catch (error) {
      if (uploading) {
        // Upload gagal: batalkan aktivitas beserta evidence yang sempat terunggah.
        await Promise.all(uploadedIds.map((id) => api.delete(`/api/attachment/${id}`).catch(() => undefined)));
        if (createdId) await api.delete(`/api/dealactivity/${createdId}`).catch(() => undefined);
        await queryClient.invalidateQueries({ queryKey: ["deal", deal.id] });
        toast.error(apiErrorMessage(error, "Gagal mengunggah dokumen. Aktivitas dibatalkan."));
      }
      return false;
    } finally {
      setSavingActivity(false);
    }
  };

  const submitLost = async () => {
    if (!lostReason || !chronology.trim()) return;
    await workflow.requestLost({
      reason: lostReason,
      chronology: chronology.trim(),
    });
    setLostReason("");
    setChronology("");
    setLostOpen(false);
  };

  const reviewLost = async (decision: "approve" | "reject") => {
    if (!pendingLost) return;
    await workflow.reviewLost({
      requestId: pendingLost.id,
      decision,
      reviewNotes,
    });
    setReviewNotes("");
    setLostOpen(false);
  };

  const createPayment = async (
    data: { type: DealPaymentType; stageName: string; amount: number; status: DealPaymentStatus; dueDate: string; paidAt: string; notes: string },
    evidence: File | null,
  ) => {
    const payment = await workflow.addPayment({
      ...data,
      dueDate: data.dueDate || null,
      paidAt: data.paidAt || null,
      notes: data.notes || null,
    });
    if (evidence) await workflow.uploadPaymentEvidence({ paymentId: payment.id, file: evidence });
  };

  const updatePayment = async (
    paymentId: string,
    data: { type: DealPaymentType; stageName: string; amount: number; status: DealPaymentStatus; dueDate: string; paidAt: string; notes: string },
    evidence: File | null,
  ) => {
    await workflow.updatePayment({
      paymentId,
      data: { ...data, dueDate: data.dueDate || null, paidAt: data.paidAt || null, notes: data.notes || null },
    });
    if (evidence) await workflow.uploadPaymentEvidence({ paymentId, file: evidence });
  };

  return (
    <PageShell>
      <div className="flex h-full min-h-0 flex-col">
        <DealHeader
          deal={deal}
          hasPendingLost={!!pendingLost}
          onLost={() => {
            if (!deal.status?.isFailedStatus) setLostOpen(true);
          }}
          onEdit={openEdit}
          onAddActivity={() => {
            setActivitySeed({});
            setActivityOpen(true);
          }}
          onChangeStage={() => {
            setSelectedStageId(deal.stageId || "");
            setStageOpen(true);
          }}
        />
        <DealTabs
          summary={<DealSummary deal={deal} stageName={stages.find((stage) => stage.id === deal.stageId)?.name} />}
          activityCount={mapped.activities.length}
          overview={(openTab) => (
            <DealOverview
              deal={deal}
              stages={stages}
              history={workflow.history}
              payments={workflow.payments}
              onCreatePayment={createPayment}
              onUpdatePayment={updatePayment}
              onDeletePayment={workflow.deletePayment}
              onUploadPaymentEvidence={async (paymentId, file) => {
                await workflow.uploadPaymentEvidence({ paymentId, file });
              }}
              isSavingPayment={workflow.isAddingPayment || workflow.isUpdatingPayment}
              isDeletingPayment={workflow.isDeletingPayment}
              isUploadingPaymentEvidence={workflow.isUploadingPaymentEvidence}
              onOpenDocuments={() => openTab("documents")}
            />
          )}
          activities={(openTab) => (
            <DealActivitiesTab
              deal={deal}
              stages={stages}
              activities={mapped.activities}
              attachments={mapped.attachments}
              payments={workflow.payments}
              latestNote={mapped.latestNote}
              changingStage={isTransitioning}
              onAddActivity={() => {
                setActivitySeed({});
                setActivityOpen(true);
              }}
              onEditNote={() => {
                setActivitySeed({
                  typeId: activityTypes.active.find((type) => /catatan|note/i.test(type.name))?.id,
                  description: mapped.latestNote ?? "",
                });
                setActivityOpen(true);
              }}
              onChangeStage={(stageId) => void requestStage(stageId)}
              onOpenOverview={() => openTab("overview")}
            />
          )}
          attachments={mapped.attachments}
        />
      </div>

      <Dialog open={lostOpen} onOpenChange={setLostOpen}>
        <DialogContent className="flex max-h-[94vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[520px]">
          <DialogHeader className="shrink-0 border-b px-6 py-3">
            <DialogTitle className="flex items-center gap-2.5 text-base text-ink">
              {pendingLost ? <ShieldCheck className="size-5 text-primary" /> : <TriangleAlert className="size-5 text-danger" />}
              {pendingLost ? "Verifikasi Lost Deal" : "Ajukan Lost Deal"}
            </DialogTitle>
            <DialogDescription>
              {pendingLost
                ? "Tinjau alasan dan kronologi sebelum memberi keputusan."
                : "Deal tidak langsung menjadi Lost. Pengajuan harus diverifikasi user lain."}
            </DialogDescription>
          </DialogHeader>
          {pendingLost ? (
            <>
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
                <div className="rounded-lg border border-[#FEDF89] bg-warning-bg px-4 py-3">
                  <p className="text-xs text-warning">Alasan Lost</p>
                  <p className="text-sm font-semibold text-warning">{pendingLost.reason}</p>
                  <p className="mt-2 text-xs text-ink-tertiary">Kronologi</p>
                  <p className="whitespace-pre-wrap text-sm text-ink-secondary">{pendingLost.chronology}</p>
                  <p className="mt-3 border-t border-[#FEDF89] pt-2 text-xs text-ink-tertiary">
                    Diajukan oleh <span className="font-medium text-ink-secondary">{pendingLost.requestedBy.name || pendingLost.requestedBy.email}</span>
                  </p>
                </div>
                <section>
                  <label htmlFor="reviewNotes" className="mb-2 block text-xs font-semibold text-ink">
                    Catatan Verifikasi <span className="font-normal text-ink-tertiary">(Opsional)</span>
                  </label>
                  <Textarea
                    id="reviewNotes"
                    rows={3}
                    maxLength={500}
                    value={reviewNotes}
                    onChange={(event) => setReviewNotes(event.target.value)}
                    placeholder="Catatan persetujuan atau penolakan..."
                  />
                  <p className="mt-1 text-right text-xs text-ink-tertiary">{reviewNotes.length} / 500</p>
                </section>
                {!canApproveLost ? (
                  <p className="flex items-center gap-2 rounded-lg bg-danger-bg px-3 py-2 text-xs text-danger-pressed">
                    <Info className="size-4 shrink-0" /> Anda tidak memiliki akses untuk memverifikasi Lost Deal.
                  </p>
                ) : pendingLost.requestedBy.id === user?.id ? (
                  <p className="flex items-center gap-2 rounded-lg bg-danger-bg px-3 py-2 text-xs text-danger-pressed">
                    <Info className="size-4 shrink-0" /> Pengaju tidak dapat memverifikasi pengajuannya sendiri.
                  </p>
                ) : null}
              </div>
              <DialogFooter className="mx-0 mb-0 shrink-0 border-t px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:justify-between sm:px-6">
                <Button variant="outline" onClick={() => setLostOpen(false)} disabled={workflow.isReviewingLost}>
                  Tutup
                </Button>
                <div className="flex gap-2">
                  <Button variant="outline" className="text-danger-pressed hover:text-danger-pressed" onClick={() => reviewLost("reject")} disabled={!canApproveLost || workflow.isReviewingLost || pendingLost.requestedBy.id === user?.id}>
                    <X className="size-4" /> Tolak
                  </Button>
                  <Button variant="destructive" onClick={() => reviewLost("approve")} disabled={!canApproveLost || workflow.isReviewingLost || pendingLost.requestedBy.id === user?.id}>
                    {workflow.isReviewingLost ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                    Setujui Lost
                  </Button>
                </div>
              </DialogFooter>
            </>
          ) : (
            <>
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
                <section>
                  <p className="mb-2 text-xs font-semibold text-ink">
                    Alasan Lost <span className="text-red-500">*</span>
                  </p>
                  <SearchableSelect
                    value={lostReason || undefined}
                    onChange={(next) => setLostReason(next ?? "")}
                    placeholder="Pilih alasan"
                    searchPlaceholder="Cari alasan..."
                    options={["Harga tidak sesuai", "Pembiayaan ditolak", "Memilih kompetitor", "Tidak dapat dihubungi", "Lainnya"].map((reason) => ({ value: reason, label: reason }))}
                    triggerClassName="h-10 w-full rounded-lg bg-white text-sm"
                  />
                </section>
                <section>
                  <label htmlFor="chronology" className="mb-2 block text-xs font-semibold text-ink">
                    Keterangan / Kronologi <span className="text-red-500">*</span>
                  </label>
                  <Textarea
                    id="chronology"
                    rows={5}
                    maxLength={1000}
                    value={chronology}
                    onChange={(event) => setChronology(event.target.value)}
                    placeholder="Jelaskan kronologi pengajuan Lost..."
                  />
                  <p className="mt-1 text-right text-xs text-ink-tertiary">{chronology.length} / 1000</p>
                </section>
                <p className="flex items-start gap-2 rounded-lg bg-neutral-surface px-3 py-2 text-xs text-ink-tertiary">
                  <Info className="mt-0.5 size-4 shrink-0 text-primary" />
                  Setelah diajukan, Deal tetap aktif sampai pengajuan disetujui oleh user yang berwenang.
                </p>
              </div>
              <DialogFooter className="mx-0 mb-0 shrink-0 border-t px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:justify-between sm:px-6">
                <Button variant="outline" onClick={() => setLostOpen(false)}>
                  Batal
                </Button>
                <Button variant="destructive" onClick={submitLost} disabled={!lostReason || !chronology.trim() || workflow.isRequestingLost}>
                  {workflow.isRequestingLost ? <Loader2 className="size-4 animate-spin" /> : <TriangleAlert className="size-4" />}
                  Ajukan Verifikasi
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={editOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
          <DialogHeader className="shrink-0 border-b px-6 py-4">
            <DialogTitle>Edit Deal</DialogTitle>
            <DialogDescription>
              Perbarui informasi transaksi Deal. Fase mengikuti konfigurasi
              Deals Pipeline.
            </DialogDescription>
          </DialogHeader>
          <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto px-6 py-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Product</Label>
              <select
                className={selectClass}
                value={editProjectId}
                onChange={(event) => {
                  setEditProjectId(event.target.value);
                  setEditUnitId("");
                }}
              >
                <option value="">Pilih product</option>
                {(projects?.data ?? [])
                  // Project nonaktif tidak dijual; project unit Deal saat ini tetap tampil.
                  .filter(
                    (project) =>
                      project.isActive ||
                      project.id === deal.unit?.variant.product.id,
                  )
                  .map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Unit</Label>
              <select
                className={selectClass}
                value={editUnitId}
                onChange={(event) => {
                  const unit = editUnitsQuery.data?.find(
                    (item) => item.id === event.target.value,
                  );
                  setEditUnitId(event.target.value);
                  // Unit lain mengikuti harga jual resminya; unit semula kembali ke harga Deal.
                  if (unit)
                    setEditAmount(
                      String(
                        unit.id === deal.unitId
                          ? (deal.amount ?? deal.expectedAmount ?? "")
                          : unit.typeVariant.currentPrice,
                      ),
                    );
                }}
                disabled={!editProjectId || editUnitsQuery.isLoading}
              >
                <option value="">
                  {editUnitsQuery.isLoading ? "Memuat unit..." : "Pilih unit"}
                </option>
                {(editUnitsQuery.data ?? [])
                  .filter(
                    (unit) =>
                      unit.status === "AVAILABLE" || unit.id === deal.unitId,
                  )
                  .map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.code} — {unit.variant.name} /{" "}
                      {unit.typeVariant.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="editAmount">Harga Deal</Label>
              <Input
                id="editAmount"
                className={inputClass}
                inputMode="numeric"
                value={editAmount}
                onChange={(event) => setEditAmount(event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="editClosingDate">Target Closing</Label>
              <Input
                id="editClosingDate"
                type="date"
                className={inputClass}
                value={editClosingDate}
                onChange={(event) => setEditClosingDate(event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Jenis Pembayaran</Label>
              <select
                className={selectClass}
                value={editPaymentMethod}
                onChange={(event) => {
                  const method = event.target.value as DealPaymentMethod;
                  setEditPaymentMethod(method);
                  if (method === "CASH") setEditBankId("");
                }}
              >
                <option value="CASH">Tunai</option>
                <option value="KPR">KPR</option>
                <option value="KPR_SHARIA">KPR Syariah</option>
              </select>
            </div>
            {editNeedsBank && (
              <div className="space-y-1.5">
                <Label>Bank Pembiayaan</Label>
                <select
                  className={selectClass}
                  value={editBankId}
                  onChange={(event) => setEditBankId(event.target.value)}
                >
                  <option value="">Pilih bank</option>
                  {banks.map((bank) => (
                    <option key={bank.id} value={bank.id}>
                      {bank.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="space-y-1.5">
              <Label>Assigned Sales</Label>
              <select
                className={selectClass}
                value={editAssignedUserId}
                onChange={(event) => setEditAssignedUserId(event.target.value)}
              >
                <option value="">Pilih sales</option>
                {users.map((sales) => (
                  <option key={sales.id} value={sales.id}>
                    {sales.name || sales.email}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="editNotes">Catatan Deal</Label>
              <Textarea
                id="editNotes"
                value={editNotes}
                onChange={(event) => setEditNotes(event.target.value)}
                rows={4}
              />
            </div>
          </div>
          <DialogFooter className="mx-0 mb-0 shrink-0 rounded-b-xl border-x-0 border-b-0 border-t px-6 py-4">
            <Button variant="outline" onClick={() => setEditDialogOpen(false)}>
              Batal
            </Button>
            <Button onClick={saveEdit} disabled={!editIsValid || isUpdating}>
              {isUpdating ? "Menyimpan..." : "Simpan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={stageOpen} onOpenChange={setStageOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ubah Fase Deal</DialogTitle>
            <DialogDescription>
              Fase berasal dari konfigurasi Deals Pipeline.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <select
              className={selectClass}
              value={selectedStageId}
              onChange={(event) => setSelectedStageId(event.target.value)}
            >
              <option value="">Pilih fase</option>
              {[...stages]
                .filter((stage) => !dealStageBlockReason(deal, stage, stages))
                .sort((a, b) => a.position - b.position)
                .map((stage) => (
                  <option key={stage.id} value={stage.id}>
                    {stage.name}
                  </option>
                ))}
            </select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setStageOpen(false)}>
              Batal
            </Button>
            <Button
              onClick={saveStage}
              disabled={!selectedStageId || isTransitioning}
            >
              {isTransitioning ? "Memindahkan..." : "Ubah Fase"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {pendingEvidenceStage && (
        <DealStageEvidenceDialog
          key={`${deal.id}:${pendingEvidenceStage.id}`}
          deal={deal}
          stage={pendingEvidenceStage}
          stages={stages}
          open
          saving={isTransitioning}
          onCancel={() => setPendingEvidenceStage(null)}
          onSave={async (documents) => {
            if (!deal.stageId) return;
            try {
              await transitionDealStage({
                id: deal.id,
                targetStageId: pendingEvidenceStage.id,
                expectedSourceStageId: deal.stageId,
                documents,
              });
              setPendingEvidenceStage(null);
            } catch {
              // Toast ditangani mutation; dialog tetap terbuka.
            }
          }}
        />
      )}

      <ActivityFormDialog
        open={activityOpen}
        onOpenChange={setActivityOpen}
        subtitle="Catat interaksi atau perkembangan terbaru pada Deal."
        stageLabel="Ubah Fase Deal"
        stageHint="Opsional. Pilih fase tujuan bila aktivitas ini membuat Deal pindah fase. Fase yang memerlukan dokumen akan meminta bukti diunggah terlebih dahulu."
        stageOptions={[...stages]
          .filter((stage) => stage.isActive && !dealStageBlockReason(deal, stage, stages))
          .sort((a, b) => a.position - b.position)
          .map((stage) => ({ value: stage.id, label: stage.name }))}
        currentStageName={stages.find((stage) => stage.id === deal.stageId)?.name}
        initialTypeId={activitySeed.typeId}
        initialDescription={activitySeed.description}
        saving={savingActivity || isCreatingActivity}
        onSubmit={saveActivity}
      />
    </PageShell>
  );
}

function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <SidebarProvider className="overflow-hidden lg:h-svh">
      <AppSidebar />
      <SidebarInset className="min-w-0 lg:min-h-0">{children}</SidebarInset>
    </SidebarProvider>
  );
}
