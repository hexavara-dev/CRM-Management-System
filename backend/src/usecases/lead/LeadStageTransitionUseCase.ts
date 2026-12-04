import { randomUUID } from 'crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import { localStorage } from '../../infrastructure/storage/localStorage.js';
import { checkDealDocuments } from '../deal/dealDocuments.js';
import { isEvidenceGrandfathered } from '../crm/evidenceGrandfathering.js';
import type { DealStageTransitionInput } from '../../presentation/validation/dealStageTransition.js';
import type { LeadSurveyStageTransitionInput } from '../../presentation/validation/leadSurveyStageTransition.js';
import { isManualViewingStatus } from '../viewing/ViewingUseCase.js';

export type LeadStageActor = { tenantId: string; userId: string; role?: string | undefined };
type Tx = Prisma.TransactionClient;
type SurveyViewingInput = LeadSurveyStageTransitionInput['viewing'];

const grandfatheredForStage = (
  db: Pick<PrismaClient, 'stage'>,
  tenantId: string,
  lead: { evidenceGrandfatheredStageIds?: unknown },
  target: { id: string; position: number },
) => isEvidenceGrandfathered(db, tenantId, 'lead', lead, target);

function assertDirection(source: { id: string; position: number }, target: { id: string; position: number }) {
  if (source.id === target.id) throw new Error('Lead is already in the selected stage');
  const forward = target.position > source.position;
  if (forward && target.position !== source.position + 1) throw new Error('Lead can only move forward one pipeline stage at a time');
  return forward;
}

/** Perpindahan Lead Pipeline yang memvalidasi evidence dan fase secara atomik. */
export class LeadStageTransitionUseCase {
  constructor(private prisma: PrismaClient, private storage: Pick<typeof localStorage, 'upload' | 'remove' | 'getPublicUrl'> = localStorage) {}

  private leadAccess(actor: LeadStageActor) {
    return actor.role === 'owner' ? {} : { assignedUserId: actor.userId };
  }

  private async saveSurveyViewing(
    tx: Tx,
    tenantId: string,
    lead: { id: string; customerId: string },
    surveyStageId: string,
    input: SurveyViewingInput,
  ) {
    if (input.customerId !== lead.customerId) throw new Error('Visit customer must match the Lead customer');
    const [customer, unit, actor, requestedStatus] = await Promise.all([
      tx.customer.findFirst({ where: { id: input.customerId, tenantId }, select: { id: true } }),
      tx.productUnit.findFirst({ where: { id: input.unitId, tenantId }, select: { id: true } }),
      input.actorId ? tx.user.findFirst({ where: { id: input.actorId, tenantId }, select: { id: true } }) : undefined,
      input.statusId
        ? tx.status.findFirst({ where: { id: input.statusId, tenantId, type: 'viewing' }, select: { id: true, name: true, type: true } })
        : tx.status.findFirst({ where: { tenantId, type: 'viewing', isDefaultStatus: true }, select: { id: true, name: true, type: true } }),
    ]);
    if (!customer) throw new Error('Customer not found');
    if (!unit) throw new Error('Project unit not found');
    if (input.actorId && !actor) throw new Error('Actor not found');
    if (!requestedStatus || !isManualViewingStatus(requestedStatus)) throw new Error('Visit status must be a supported manual status');
    const status = requestedStatus;

    const createData: Prisma.ViewingCreateInput = {
      tenant: { connect: { id: tenantId } },
      customer: { connect: { id: customer.id } },
      unit: { connect: { id: unit.id } },
      status: { connect: { id: status.id } },
      lead: { connect: { id: lead.id } },
      surveyStage: { connect: { id: surveyStageId } },
      scheduledAt: input.scheduledAt,
      durationMinutes: input.durationMinutes,
    };
    const updateData: Prisma.ViewingUpdateInput = {
      customer: { connect: { id: customer.id } },
      unit: { connect: { id: unit.id } },
      status: { connect: { id: status.id } },
      scheduledAt: input.scheduledAt,
      durationMinutes: input.durationMinutes,
      actor: actor ? { connect: { id: actor.id } } : { disconnect: true },
    };
    if (actor) createData.actor = { connect: { id: actor.id } };
    if (input.name !== undefined && input.name !== null) {
      createData.name = input.name;
      updateData.name = input.name;
    }
    if (input.email !== undefined && input.email !== null) {
      createData.email = input.email;
      updateData.email = input.email;
    }
    if (input.notes !== undefined && input.notes !== null) {
      createData.notes = input.notes;
      updateData.notes = input.notes;
    }
    return tx.viewing.upsert({
      where: { leadId_surveyStageId: { leadId: lead.id, surveyStageId } },
      create: createData,
      update: updateData,
      select: { id: true },
    });
  }

  async getSurveyViewing(leadId: string, actor: LeadStageActor, surveyStageId: string) {
    const [lead, stage] = await Promise.all([
      this.prisma.lead.findFirst({
        where: { id: leadId, tenantId: actor.tenantId, isDeal: false, isDeleted: false, archivedAt: null, ...this.leadAccess(actor) },
        select: { id: true },
      }),
      this.prisma.stage.findFirst({
        where: { id: surveyStageId, tenantId: actor.tenantId, entityType: 'lead', isActive: true, isSurveyPlan: true },
        select: { id: true },
      }),
    ]);
    if (!lead) throw new Error('Lead not found');
    if (!stage) throw new Error('Survey pipeline stage not found');

    return this.prisma.viewing.findFirst({
      where: { tenantId: actor.tenantId, leadId: lead.id, surveyStageId: stage.id },
      include: {
        actor: { select: { id: true, name: true, email: true } },
        status: true,
        unit: { select: { id: true, code: true, name: true, variant: { select: { product: { select: { id: true, name: true, code: true } } } } } },
      },
    });
  }

  async transition(leadId: string, actor: LeadStageActor, input: DealStageTransitionInput, files: Express.Multer.File[] = [], viewing?: SurveyViewingInput) {
    const initial = await this.prisma.lead.findFirst({
      where: { id: leadId, tenantId: actor.tenantId, isDeal: false, isDeleted: false, archivedAt: null, ...this.leadAccess(actor) },
      select: { stageId: true, evidenceGrandfatheredStageIds: true, stage: { select: { id: true, position: true } } },
    });
    if (!initial?.stage || !initial.stageId) throw new Error('Lead does not have a current pipeline stage');
    if (initial.stageId !== input.expectedSourceStageId) throw new Error('Lead stage changed; reload and try again');
    const target = await this.prisma.stage.findFirst({
      where: { id: input.targetStageId, tenantId: actor.tenantId, entityType: 'lead', isActive: true },
      select: { id: true, position: true, isSurveyPlan: true, evidences: { orderBy: { sortOrder: 'asc' }, select: { name: true, fileTypes: true, isRequired: true, paymentMethods: true } } },
    });
    if (!target) throw new Error('Lead pipeline stage not found');
    if (viewing && !target.isSurveyPlan) throw new Error('Visit schedule is only valid for a survey plan stage');
    const forward = assertDirection(initial.stage, target);
    if (!forward && (input.documents.length || files.length)) throw new Error('Evidence is not accepted for a backward stage move');

    const existing = forward ? await this.prisma.attachment.findMany({
      where: { tenantId: actor.tenantId, leadId, documentStageId: target.id, documentName: { not: null } },
      select: { documentName: true },
    }) : [];
    const completed = new Set(existing.flatMap(({ documentName }) => (documentName ? [documentName] : [])));
    const documents = forward && !(await grandfatheredForStage(this.prisma, actor.tenantId, initial, target)) ? checkDealDocuments(
      target.evidences.map((requirement) => ({ ...requirement, isRequired: requirement.isRequired && !completed.has(requirement.name) })),
      'CASH', input.documents, files,
    ) : [];
    const stored = documents.map((item) => ({ ...item, path: `${actor.tenantId}/lead/${leadId}/${randomUUID()}.${item.ext}` }));

    try {
      for (const item of stored) await this.storage.upload(item.path, item.file.buffer);
      return await this.prisma.$transaction(async (tx) => {
        const [current, currentTarget] = await Promise.all([
          tx.lead.findFirst({
            where: { id: leadId, tenantId: actor.tenantId, isDeal: false, isDeleted: false, archivedAt: null, ...this.leadAccess(actor) },
            select: { id: true, customerId: true, stageId: true, evidenceGrandfatheredStageIds: true, stage: { select: { id: true, name: true, position: true } } },
          }),
          tx.stage.findFirst({
            where: { id: input.targetStageId, tenantId: actor.tenantId, entityType: 'lead', isActive: true },
            select: { id: true, name: true, position: true, isSurveyPlan: true, evidences: { orderBy: { sortOrder: 'asc' }, select: { name: true, fileTypes: true, isRequired: true, paymentMethods: true } } },
          }),
        ]);
        if (!current?.stage || !currentTarget) throw new Error('Lead pipeline stage not found');
        if (viewing && !currentTarget.isSurveyPlan) throw new Error('Visit schedule is only valid for a survey plan stage');
        if (current.stageId !== input.expectedSourceStageId) throw new Error('Lead stage changed; reload and try again');
        const stillForward = assertDirection(current.stage, currentTarget);
        if (stillForward && !(await grandfatheredForStage(tx, actor.tenantId, current, currentTarget))) {
          const fulfilled = await tx.attachment.findMany({
            where: { tenantId: actor.tenantId, leadId, documentStageId: currentTarget.id, documentName: { not: null } },
            select: { documentName: true },
          });
          const names = new Set(fulfilled.flatMap(({ documentName }) => (documentName ? [documentName] : [])));
          checkDealDocuments(currentTarget.evidences.map((requirement) => ({ ...requirement, isRequired: requirement.isRequired && !names.has(requirement.name) })), 'CASH', input.documents, files);
        }
        if (stored.length) await tx.attachment.createMany({ data: stored.map(({ name, file, path }) => ({
          tenantId: actor.tenantId, leadId, documentName: name, documentStageId: currentTarget.id,
          fileName: file.originalname.slice(0, 191), fileUrl: this.storage.getPublicUrl(path).publicUrl,
          fileType: file.mimetype, fileSize: file.size, uploadedById: actor.userId,
        })) });
        const savedViewing = viewing
          ? await this.saveSurveyViewing(tx, actor.tenantId, current, currentTarget.id, viewing)
          : undefined;
        // The stage changes only after every dependent row is ready in this transaction.
        const updated = await tx.lead.update({ where: { id: leadId }, data: { stageId: currentTarget.id }, select: { id: true, stageId: true } });
        await tx.leadActivity.create({ data: {
          tenantId: actor.tenantId, leadId, customerId: current.customerId, actorId: actor.userId, activityType: 'stage_changed',
          notes: { create: { tenantId: actor.tenantId, content: `Fase Lead diubah dari ${current.stage.name} ke ${currentTarget.name}.` } },
        } });
        await tx.auditLog.create({ data: {
          tenantId: actor.tenantId, entityId: leadId, entityType: 'lead', actorId: actor.userId, action: 'stage_changed',
          changes: { stageId: { old: current.stageId, new: currentTarget.id }, evidenceNames: stored.map(({ name }) => name), ...(savedViewing ? { viewingId: savedViewing.id } : {}) },
        } });
        return { ...updated, ...(savedViewing ? { viewingId: savedViewing.id } : {}) };
      }, { isolationLevel: 'ReadCommitted' });
    } catch (error) {
      await this.storage.remove(stored.map(({ path }) => path));
      throw error;
    }
  }

  async transitionWithViewing(leadId: string, actor: LeadStageActor, input: LeadSurveyStageTransitionInput, files: Express.Multer.File[] = []) {
    const { viewing, ...transition } = input;
    return this.transition(leadId, actor, transition, files, viewing);
  }
}
