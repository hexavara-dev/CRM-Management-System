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
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Textarea } from "@/components/ui/textarea";
import { useActivities } from "@/hooks/use-activities";
import { useDealDetailWorkflow } from "@/hooks/use-deal-detail-workflow";
import { useDealDetail, useDeals } from "@/hooks/use-deals";
import { usePipelineStages, type PipelineStage } from "@/hooks/use-pipeline-stages";
import type { Activity, Attachment } from "@/lib/data";
import type {
  AttachmentRecord,
  DealActivity,
} from "@/types/activity";
import type { DealPaymentStatus, DealPaymentType } from "@/types/deal";
import { Check, Flag, Info, Loader2, ShieldCheck, Tag, TriangleAlert, X } from "lucide-react";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useDealTemplateOf } from "@/hooks/use-deal-form";
import { AddDealDialog } from "../components/add-deal-dialog";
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
import { cn } from "@/lib/utils";
import { apiErrorMessage } from "@/lib/api-error";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { applicableDealEvidences, DealStageEvidenceDialog, isDealEvidenceGrandfathered } from "../components/deal-stage-evidence-dialog";


export default function DealDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const canApproveLost = hasPermission(user, "deals.approve");
  const { data: deal, isLoading, isError } = useDealDetail(params.id);
  const { transitionDealStage, isTransitioning } = useDeals({}, false);
  const stagesQuery = usePipelineStages("deal");
  const stages = stagesQuery.data ?? [];
  const { createLeadActivity, isCreatingActivity } = useActivities();
  const workflow = useDealDetailWorkflow(params.id);

  const [lostOpen, setLostOpen] = useState(false);
  const [lostReason, setLostReason] = useState("");
  const [chronology, setChronology] = useState("");
  const [reviewNotes, setReviewNotes] = useState("");
  const [editOpen, setEditOpen] = useState(false);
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
  // Template Deal saat Deal dibuat: urutan field Edit Deal dan field tambahan di detail.
  const dealTemplate = useDealTemplateOf(params.id);
  useEffect(() => {
    if (!deal || !editRequested || editOpen) return;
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
    setEditOpen(true);
  };

  const setEditDialogOpen = (open: boolean) => {
    setEditOpen(open);
    if (!open && editRequested) {
      router.replace(`/deals/${deal.id}`, { scroll: false });
    }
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
              templateFields={dealTemplate.data?.fields}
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

      {editOpen && (
        <AddDealDialog mode="edit" deal={deal} onClose={() => setEditDialogOpen(false)} onCreated={() => setEditDialogOpen(false)} />
      )}

      <Dialog open={stageOpen} onOpenChange={setStageOpen}>
        <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[480px]">
          <DialogHeader className="shrink-0 border-b px-6 py-4 text-left">
            <DialogTitle className="flex items-center gap-2.5 text-base text-ink">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-surface text-primary">
                <Flag className="size-5" />
              </span>
              Ubah Fase Deal
            </DialogTitle>
            <DialogDescription>Pilih fase tujuan. Urutan fase mengikuti konfigurasi Deals Pipeline.</DialogDescription>
          </DialogHeader>
          <div role="radiogroup" aria-label="Fase tujuan" className="min-h-0 flex-1 space-y-2 overflow-y-auto px-6 py-4">
            {[...stages]
              .filter((stage) => stage.isActive !== false)
              .sort((a, b) => a.position - b.position)
              .map((stage) => {
                const current = stage.id === deal.stageId;
                const reason = dealStageBlockReason(deal, stage, stages);
                const selected = selectedStageId === stage.id;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={!!reason}
                    onClick={() => setSelectedStageId(stage.id)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors",
                      selected ? "border-primary bg-primary-surface" : "border-neutral-border hover:bg-neutral-surface",
                      reason && "cursor-not-allowed opacity-60 hover:bg-transparent",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-4 shrink-0 items-center justify-center rounded-full border",
                        selected ? "border-primary bg-primary" : "border-ink-muted",
                      )}
                    >
                      {selected && <span className="size-1.5 rounded-full bg-white" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-ink">{stage.name}</span>
                      {(reason && !current ? reason : stage.description) && (
                        <span className="block truncate text-xs text-ink-tertiary">{reason && !current ? reason : stage.description}</span>
                      )}
                    </span>
                    {current && (
                      <span className="shrink-0 rounded-full bg-primary-surface px-2 py-0.5 text-xs font-medium text-primary">Saat ini</span>
                    )}
                  </button>
                );
              })}
            {stages.length === 0 && <p className="py-6 text-center text-sm text-ink-secondary">Deals Pipeline belum memiliki fase.</p>}
          </div>
          <DialogFooter className="mx-0 mb-0 shrink-0 border-t px-6 py-4 sm:justify-between">
            <Button variant="outline" onClick={() => setStageOpen(false)}>
              Batal
            </Button>
            <Button onClick={saveStage} disabled={!selectedStageId || isTransitioning}>
              {isTransitioning ? <Loader2 className="size-4 animate-spin" /> : <Flag className="size-4" />}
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
