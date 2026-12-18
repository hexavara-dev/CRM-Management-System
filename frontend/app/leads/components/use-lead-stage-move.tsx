"use client";

import { useState } from "react";
import { AddDealDialog } from "@/app/deals/components/add-deal-dialog";
import { isLeadEvidenceGrandfathered, LeadStageEvidenceDialog } from "@/app/leads/components/lead-stage-evidence-dialog";
import { AddViewingScheduleDialog } from "@/app/viewings/components/add-viewing-schedule-dialog";
import type { DealLeadOption } from "@/hooks/use-create-deal";
import { type LeadSurveyViewingPayload, useLeadSurveyViewing } from "@/hooks/use-leads";
import type { PipelineStage } from "@/hooks/use-pipeline-stages";
import type { Lead } from "@/types/lead";

type StageDocuments = { name: string; file: File }[];
type Transition = { id: string; targetStageId: string; expectedSourceStageId: string; documents?: StageDocuments };

/** Bentuk Lead yang dipakai dialog Deal (sama seperti daftar Lead di Tambah Deal). */
export function toDealLeadOption(lead: Lead): DealLeadOption {
  const name = [lead.customer.firstName, lead.customer.lastName].filter(Boolean).join(" ");
  return {
    id: lead.id,
    name,
    email: lead.customer.email ?? null,
    phone: lead.customer.phoneNumber ?? null,
    project: lead.project ? { id: lead.project.id, name: lead.project.name } : null,
    labels: lead.labels,
  };
}

/** Status target untuk lead: boleh dipilih, butuh evidence, atau diblokir bila fase asal tidak dikenal. */
export function leadStageMoveState(lead: Lead, stage: PipelineStage, sortedStages: PipelineStage[]) {
  if (stage.id === lead.stageId) return undefined;
  const source = sortedStages.find((item) => item.id === lead.stageId);
  if (!source) return "blocked" as const;
  if (stage.position < source.position) return "allowed" as const;
  return !isLeadEvidenceGrandfathered(lead, stage, sortedStages) && stage.evidences.length > 0
    ? ("evidence" as const)
    : ("allowed" as const);
}

/**
 * Alur pindah fase Lead yang sama untuk Pipeline (drag & drop) dan List Leads (dropdown):
 * boleh lompat fase, evidence wajib hanya untuk fase tujuan, dan jadwal visit untuk fase survey.
 */
export function useLeadStageMove({
  stages,
  transitionLeadStage,
  transitionLeadStageWithViewing,
  saving,
}: {
  stages: PipelineStage[];
  transitionLeadStage: (input: Transition) => Promise<unknown>;
  transitionLeadStageWithViewing: (input: Transition & { viewing: LeadSurveyViewingPayload }) => Promise<unknown>;
  saving: boolean;
}) {
  const sortedStages = [...stages].sort((a, b) => a.position - b.position);
  const [pendingMove, setPendingMove] = useState<{ lead: Lead; stage: PipelineStage }>();
  const [pendingSurveyMove, setPendingSurveyMove] = useState<{ lead: Lead; stage: PipelineStage; documents: StageDocuments }>();
  /** Lead yang dipindah ke fase akhir (Converted to Deal): dikonversi lewat dialog Deal, bukan sekadar pindah fase. */
  const [pendingConvert, setPendingConvert] = useState<Lead>();
  const surveyViewingQuery = useLeadSurveyViewing(pendingSurveyMove?.lead.id, pendingSurveyMove?.stage.id);

  const transitionMove = (move: { lead: Lead; stage: PipelineStage }, documents: StageDocuments = []) =>
    transitionLeadStage({ id: move.lead.id, targetStageId: move.stage.id, expectedSourceStageId: move.lead.stageId!, documents });

  const requestMove = async (lead: Lead, targetStage: PipelineStage) => {
    if (lead.stageId === targetStage.id) return;
    const sourceStage = sortedStages.find((stage) => stage.id === lead.stageId);
    const forward = !!sourceStage && targetStage.position > sourceStage.position;
    if (forward && targetStage.isTerminalStage) {
      setPendingConvert(lead);
      return;
    }
    if (forward && !isLeadEvidenceGrandfathered(lead, targetStage, sortedStages) && targetStage.evidences.length > 0) {
      setPendingMove({ lead, stage: targetStage });
      return;
    }
    if (targetStage.isSurveyPlan) {
      setPendingSurveyMove({ lead, stage: targetStage, documents: [] });
      return;
    }
    try {
      await transitionMove({ lead, stage: targetStage });
    } catch {
      // Mutation sudah menampilkan toast; lead tetap di fase asal.
    }
  };

  const confirmMove = async (documents: StageDocuments) => {
    if (!pendingMove) return;
    try {
      if (pendingMove.stage.isSurveyPlan) {
        setPendingSurveyMove({ ...pendingMove, documents });
      } else {
        await transitionMove(pendingMove, documents);
      }
      setPendingMove(undefined);
    } catch {
      // Dialog dan berkas tetap terbuka agar user dapat memperbaikinya.
    }
  };

  const saveSurveyMove = async (viewing: LeadSurveyViewingPayload) => {
    if (!pendingSurveyMove) return;
    await transitionLeadStageWithViewing({
      id: pendingSurveyMove.lead.id,
      targetStageId: pendingSurveyMove.stage.id,
      expectedSourceStageId: pendingSurveyMove.lead.stageId!,
      documents: pendingSurveyMove.documents,
      viewing,
    });
    setPendingSurveyMove(undefined);
  };

  const dialogs = (
    <>
      {pendingConvert && (
        <AddDealDialog
          mode="convert"
          initialLead={toDealLeadOption(pendingConvert)}
          onClose={() => setPendingConvert(undefined)}
          onCreated={() => setPendingConvert(undefined)}
        />
      )}
      {pendingMove && (
        <LeadStageEvidenceDialog lead={pendingMove.lead} stage={pendingMove.stage} stages={sortedStages} open saving={saving} onCancel={() => setPendingMove(undefined)} onSave={confirmMove} />
      )}
      <AddViewingScheduleDialog
        lead={pendingSurveyMove?.lead}
        open={!!pendingSurveyMove}
        saving={saving}
        loadingExisting={surveyViewingQuery.isLoading}
        existingViewing={surveyViewingQuery.data}
        onOpenChange={(open) => !open && setPendingSurveyMove(undefined)}
        onSave={saveSurveyMove}
      />
    </>
  );

  return { requestMove, dialogs, sortedStages };
}
