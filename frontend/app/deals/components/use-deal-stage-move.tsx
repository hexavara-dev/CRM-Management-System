"use client";

import { useState } from "react";
import { toast } from "sonner";
import { applicableDealEvidences, DealStageEvidenceDialog, isDealEvidenceGrandfathered } from "@/app/deals/components/deal-stage-evidence-dialog";
import { dealStageBlockReason } from "@/app/deals/components/deal-stage-rules";
import type { PipelineStage } from "@/hooks/use-pipeline-stages";
import type { Deal } from "@/types/deal";

type StageDocuments = { name: string; file: File }[];
type Transition = { id: string; targetStageId: string; expectedSourceStageId: string; documents?: StageDocuments };

/**
 * Alur pindah fase Deal (sama dengan detail Deal & Pipeline): cek aturan blokir, evidence wajib untuk fase tujuan
 * yang lebih maju, lalu transisi. `dialogs` wajib dirender oleh pemakai.
 */
export function useDealStageMove({
  stages,
  transitionDealStage,
  saving,
}: {
  stages: PipelineStage[];
  transitionDealStage: (input: Transition) => Promise<unknown>;
  saving: boolean;
}) {
  const [pending, setPending] = useState<{ deal: Deal; stage: PipelineStage }>();

  const requestMove = async (deal: Deal, target: PipelineStage) => {
    const source = stages.find((stage) => stage.id === deal.stageId);
    if (!source || !deal.stageId || source.id === target.id) return;
    const blocked = dealStageBlockReason(deal, target, stages);
    if (blocked) {
      toast.error(blocked);
      return;
    }
    const forward = target.position > source.position;
    if (forward && !isDealEvidenceGrandfathered(deal, target, stages) && applicableDealEvidences(target, deal).length > 0) {
      setPending({ deal, stage: target });
      return;
    }
    try {
      await transitionDealStage({ id: deal.id, targetStageId: target.id, expectedSourceStageId: deal.stageId });
    } catch {
      // Toast ditangani mutation.
    }
  };

  const dialogs = pending ? (
    <DealStageEvidenceDialog
      key={`${pending.deal.id}:${pending.stage.id}`}
      deal={pending.deal}
      stage={pending.stage}
      stages={stages}
      open
      saving={saving}
      onCancel={() => setPending(undefined)}
      onSave={async (documents) => {
        if (!pending.deal.stageId) return;
        try {
          await transitionDealStage({
            id: pending.deal.id,
            targetStageId: pending.stage.id,
            expectedSourceStageId: pending.deal.stageId,
            documents,
          });
          setPending(undefined);
        } catch {
          // Dialog tetap terbuka agar user dapat memperbaikinya.
        }
      }}
    />
  ) : null;

  return { requestMove, dialogs };
}
