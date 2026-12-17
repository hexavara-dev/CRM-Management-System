import { Prisma, type PrismaClient } from '@prisma/client';

export const DEAL_LEAD_INCLUDE = {
  customer: { include: { organization: true } },
  source: true,
  stage: true,
  status: true,
  assignedUser: {
    select: { id: true, tenantId: true, email: true, name: true, role: true, createdAt: true },
  },
  unit: {
    include: {
      variant: { include: { product: { select: { id: true, name: true, code: true } } } },
      typeVariant: true,
    },
  },
  financingBank: true,
} satisfies Prisma.LeadInclude;

export type DealLeadRow = Prisma.LeadGetPayload<{ include: typeof DEAL_LEAD_INCLUDE }>;

export const dealLookup = (id: string, tenantId: string): Prisma.LeadWhereInput => ({
  tenantId,
  isDeal: true,
  OR: [{ id }, { legacyDealId: id }],
});

export async function resolveDealLead(
  db: Pick<PrismaClient, 'lead'> | Prisma.TransactionClient,
  id: string,
  tenantId: string,
) {
  const deal = await db.lead.findFirst({
    where: dealLookup(id, tenantId),
    select: { id: true, legacyDealId: true },
  });
  if (!deal) throw new Error('Deal not found');
  return deal;
}

/** Menjaga kontrak API Deal lama walau sumber datanya sekarang row Lead. */
export function presentDeal(row: DealLeadRow, extra: Record<string, unknown> = {}) {
  const createdAt = row.dealCreatedAt ?? row.convertedDate ?? row.createdAt;
  return {
    id: row.id,
    tenantId: row.tenantId,
    leadId: row.id,
    assignedUserId: row.assignedUserId,
    stageId: row.stageId,
    statusId: row.statusId,
    refCode: row.refCode,
    dealType: row.dealType,
    expectedAmount: row.expectedAmount,
    amount: row.amount,
    currency: row.currency,
    expectedClosingDate: row.expectedClosingDate,
    closingDate: row.closingDate,
    lostReason: row.lostReason,
    lostNotes: row.lostNotes,
    unitId: row.unitId,
    unitClaimed: row.unitClaimed,
    paymentMethod: row.paymentMethod,
    bankName: row.bankName,
    notes: row.dealNotes,
    financingBankId: row.financingBankId,
    /** Versi template form Deal dan isian custom field-nya. */
    formTemplateVersionId: row.dealFormTemplateVersionId,
    customValues: row.dealCustomValues ?? {},
    createdAt,
    updatedAt: row.updatedAt,
    confirmedAt: row.confirmedAt,
    evidenceGrandfatheredStageIds: row.dealEvidenceGrandfatheredStageIds,
    assignedUser: row.assignedUser,
    stage: row.stage,
    status: row.status,
    source: row.source,
    unit: row.unit,
    financingBank: row.financingBank,
    lead: {
      id: row.id,
      tenantId: row.tenantId,
      customerId: row.customerId,
      customer: row.customer,
      sourceId: row.sourceId,
      source: row.source,
      projectId: row.projectId,
      productVariantId: row.productVariantId,
      priority: row.priority,
      type: row.type,
      budget: row.budget,
      needsNotes: row.needsNotes,
      converted: row.converted,
      convertedDate: row.convertedDate,
      createdAt: row.createdAt,
    },
    ...extra,
  };
}

export type PreDealState = {
  assignedUserId: string | null;
  sourceId: string | null;
  stageId: string | null;
  statusId: string | null;
  type: string | null;
  evidenceGrandfatheredStageIds: Prisma.JsonValue | null;
};

export const preDealStateOf = (lead: PreDealState): Prisma.InputJsonObject => ({
  assignedUserId: lead.assignedUserId,
  sourceId: lead.sourceId,
  stageId: lead.stageId,
  statusId: lead.statusId,
  type: lead.type,
  evidenceGrandfatheredStageIds: lead.evidenceGrandfatheredStageIds,
});

function nullableString(value: unknown) {
  return typeof value === 'string' && value ? value : null;
}

export function readPreDealState(value: Prisma.JsonValue | null): PreDealState {
  const state = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  return {
    assignedUserId: nullableString(state.assignedUserId),
    sourceId: nullableString(state.sourceId),
    stageId: nullableString(state.stageId),
    statusId: nullableString(state.statusId),
    type: nullableString(state.type),
    evidenceGrandfatheredStageIds:
      state.evidenceGrandfatheredStageIds === undefined
        ? null
        : state.evidenceGrandfatheredStageIds,
  };
}

export async function restoredLeadState(
  tx: Prisma.TransactionClient,
  tenantId: string,
  value: Prisma.JsonValue | null,
) {
  const state = readPreDealState(value);
  const [assignedUser, source, stage, status, defaultStage, defaultStatus] = await Promise.all([
    state.assignedUserId
      ? tx.user.findFirst({ where: { id: state.assignedUserId, tenantId }, select: { id: true } })
      : null,
    state.sourceId
      ? tx.source.findFirst({ where: { id: state.sourceId, tenantId, type: 'lead' }, select: { id: true } })
      : null,
    state.stageId
      ? tx.stage.findFirst({ where: { id: state.stageId, tenantId, entityType: 'lead' }, select: { id: true } })
      : null,
    state.statusId
      ? tx.status.findFirst({ where: { id: state.statusId, tenantId, type: 'lead' }, select: { id: true } })
      : null,
    tx.stage.findFirst({
      where: { tenantId, entityType: 'lead', isDefaultStage: true, isActive: true },
      select: { id: true },
    }),
    tx.status.findFirst({
      where: { tenantId, type: 'lead', isDefaultStatus: true },
      select: { id: true },
    }),
  ]);
  return {
    assignedUserId: assignedUser?.id ?? null,
    sourceId: source?.id ?? null,
    stageId: stage?.id ?? defaultStage?.id ?? null,
    statusId: status?.id ?? defaultStatus?.id ?? null,
    type: state.type,
    evidenceGrandfatheredStageIds: state.evidenceGrandfatheredStageIds ?? Prisma.JsonNull,
  } satisfies Prisma.LeadUncheckedUpdateInput;
}
