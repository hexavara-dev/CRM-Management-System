import type { PipelineStage } from "@/hooks/use-pipeline-stages";

type StageDeal = {
  stageId?: string | null;
  status?: { isClosingStatus?: boolean | null; isFailedStatus?: boolean | null } | null;
};

/**
 * Alasan Deal tidak boleh dipindah ke fase tujuan (null = boleh), sama dengan aturan backend:
 * Deal Lost terkunci, Deal Won tidak bisa mundur ke fase sebelumnya.
 */
export function dealStageBlockReason(deal: StageDeal, target: Pick<PipelineStage, "id" | "position">, stages: Pick<PipelineStage, "id" | "position">[]) {
  if (target.id === deal.stageId) return "Deal sudah berada di fase ini";
  if (deal.status?.isFailedStatus) return "Deal Lost tidak dapat dipindah fase";
  const source = stages.find((stage) => stage.id === deal.stageId);
  if (!source) return "Fase Deal saat ini tidak ditemukan";
  if (deal.status?.isClosingStatus && target.position < source.position) return "Deal Won tidak dapat mundur ke fase sebelumnya";
  return null;
}
