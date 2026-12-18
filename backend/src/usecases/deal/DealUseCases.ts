import { Prisma, type PrismaClient } from '@prisma/client';
import { expireOverdueReservations } from '../reservation/reservationStatus.js';
import { assertDealPrice, assertUnitSellable, lockDeal, syncDealUnit } from './dealUnit.js';
import type { IRepository } from '../../domain/repositories/IRepository.js';
import type { CreateDealDTO, UpdateDealDTO } from '../../presentation/dtos/DealDTO.js';
import { DEAL_LEAD_INCLUDE, dealLookup, presentDeal, restoredLeadState } from './dealLead.js';
import { DealFormUseCase } from '../crm/DealFormUseCase.js';

const publicUser = { id: true, name: true, email: true } as const;

const DETAIL_INCLUDE = {
  ...DEAL_LEAD_INCLUDE,
  activities: {
    include: {
      notes: true,
      tasks: { include: { assignedUser: { select: { id: true, name: true, email: true } } } },
      callLogs: true,
      actor: { select: publicUser },
    },
    orderBy: { createdAt: 'desc' },
  },
  attachments: {
    include: { uploadedBy: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'desc' },
  },
  dealActivities: {
    include: {
      notes: true,
      tasks: { include: { assignedUser: { select: { id: true, name: true, email: true } } } },
      callLogs: true,
      actor: { select: publicUser },
    },
    orderBy: { createdAt: 'desc' },
  },
  dealAttachments: { include: { uploadedBy: { select: { id: true, name: true } } } },
  dealPayments: {
    include: { recordedBy: { select: { id: true, name: true, email: true } } },
    orderBy: [{ type: 'asc' }, { createdAt: 'asc' }],
  },
  dealLostRequests: {
    include: {
      requestedBy: { select: { id: true, name: true, email: true } },
      reviewedBy: { select: { id: true, name: true, email: true } },
    },
    orderBy: { requestedAt: 'desc' },
  },
} satisfies Prisma.LeadInclude;

const LIST_INCLUDE = {
  ...DEAL_LEAD_INCLUDE,
  // Label prospek (Deal = record Lead yang sama), untuk badge dan filter di daftar.
  labelAssignments: { include: { label: true }, orderBy: { createdAt: 'asc' } },
  // Aktivitas terakhir untuk ringkasan di quick action mobile.
  dealActivities: {
    orderBy: { createdAt: 'desc' },
    take: 1,
    select: {
      id: true,
      activityType: true,
      activityDate: true,
      createdAt: true,
      actor: { select: { id: true, name: true } },
      notes: { select: { content: true }, take: 1 },
    },
  },
  dealAttachments: {
    where: { documentStageId: { not: null } },
    select: {
      id: true,
      documentName: true,
      documentStageId: true,
      fileName: true,
      fileUrl: true,
      fileType: true,
      fileSize: true,
      createdAt: true,
    },
  },
} satisfies Prisma.LeadInclude;

const ACTIVE_DEAL_STATUS: Prisma.LeadWhereInput = {
  OR: [{ statusId: null }, { status: { is: { isFailedStatus: false } } }],
};

export type DealListFilters = {
  stageId?: string | undefined;
  labelId?: string | undefined;
  assignedUserId?: string | undefined;
  paymentMethod?: 'CASH' | 'KPR' | 'KPR_SHARIA' | undefined;
  bankName?: string | undefined;
  projectId?: string | undefined;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
};

export class DealUseCases {
  constructor(
    private dealRepository: IRepository<unknown>,
    _dealActivityRepository?: IRepository<unknown>,
    private leadRepository?: IRepository<unknown>,
    private userRepository?: IRepository<unknown>,
    private stageRepository?: IRepository<unknown>,
    private statusRepository?: IRepository<unknown>,
    private prisma?: PrismaClient,
  ) {}

  private assertPayment(dto: Pick<CreateDealDTO | UpdateDealDTO, 'paymentMethod' | 'bankName' | 'financingBankId'>) {
    if (dto.paymentMethod === 'CASH' && (dto.bankName || dto.financingBankId)) {
      throw new Error('Bank must be empty for cash payment');
    }
    if ((dto.paymentMethod === 'KPR' || dto.paymentMethod === 'KPR_SHARIA') && !dto.bankName?.trim() && !dto.financingBankId) {
      throw new Error('Bank is required for KPR payment');
    }
  }

  private async validateRelations(dto: CreateDealDTO | UpdateDealDTO, tenantId: string) {
    if (!this.prisma) {
      const [lead, assignedUser, stage, status] = await Promise.all([
        dto.leadId && this.leadRepository ? this.leadRepository.findOne({ id: dto.leadId, tenantId }) : undefined,
        dto.assignedUserId && this.userRepository ? this.userRepository.findOne({ id: dto.assignedUserId, tenantId }) : undefined,
        dto.stageId && this.stageRepository ? this.stageRepository.findOne({ id: dto.stageId, tenantId, entityType: 'deal' }) : undefined,
        dto.statusId && this.statusRepository ? this.statusRepository.findOne({ id: dto.statusId, tenantId, type: 'deal' }) : undefined,
      ]);
      if (dto.leadId && this.leadRepository && !lead) throw new Error('Lead not found');
      if (dto.assignedUserId && this.userRepository && !assignedUser) throw new Error('Assigned user not found');
      if (dto.stageId && this.stageRepository && !stage) throw new Error('Stage not found');
      if (dto.statusId && this.statusRepository && !status) throw new Error('Deal status not found');
      this.assertPayment(dto);
      return;
    }
    const [assignedUser, stage, status, unit, financingBank] = await Promise.all([
      dto.assignedUserId
        ? this.prisma.user.findFirst({ where: { id: dto.assignedUserId, tenantId }, select: { id: true } })
        : undefined,
      dto.stageId
        ? this.prisma.stage.findFirst({ where: { id: dto.stageId, tenantId, entityType: 'deal' }, select: { id: true } })
        : undefined,
      dto.statusId
        ? this.prisma.status.findFirst({ where: { id: dto.statusId, tenantId, type: 'deal' }, select: { id: true } })
        : undefined,
      dto.unitId
        ? this.prisma.productUnit.findFirst({ where: { id: dto.unitId, tenantId }, select: { id: true } })
        : undefined,
      dto.financingBankId
        ? this.prisma.financingBank.findFirst({ where: { id: dto.financingBankId, tenantId, isActive: true }, select: { id: true } })
        : undefined,
    ]);
    if (dto.assignedUserId && !assignedUser) throw new Error('Assigned user not found');
    if (dto.stageId && !stage) throw new Error('Stage not found');
    if (dto.statusId && !status) throw new Error('Deal status not found');
    if (dto.unitId && !unit) throw new Error('Unit not found');
    if (dto.financingBankId && !financingBank) throw new Error('Financing bank not found');
    this.assertPayment(dto);
  }

  async getDeal(id: string, tenantId?: string) {
    if (!tenantId) throw new Error('Tenant context missing');
    if (!this.prisma) {
      const deal = await this.dealRepository.findOne({ id, tenantId });
      if (!deal) throw new Error('Deal not found');
      return deal;
    }
    const deal = await this.prisma.lead.findFirst({ where: dealLookup(id, tenantId), include: DETAIL_INCLUDE });
    if (!deal) throw new Error('Deal not found');

    const activities = [
      ...(deal.dealActivities ?? [])
        .filter((activity) => activity.activityType !== 'deal_created')
        .map((activity) => ({ ...activity, source: 'deal' as const })),
      ...(deal.activities ?? []).map((activity) => ({
        id: activity.id,
        tenantId: activity.tenantId,
        dealId: deal.id,
        customerId: activity.customerId,
        actorId: activity.actorId,
        activityType: activity.activityType,
        createdAt: activity.createdAt,
        notes: activity.notes,
        tasks: activity.tasks,
        callLogs: activity.callLogs,
        source: 'lead' as const,
      })),
    ].sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime());

    const attachments = [
      ...(deal.dealAttachments ?? []).map((attachment) => ({ ...attachment, source: 'deal' as const })),
      ...(deal.attachments ?? []).map((attachment) => ({ ...attachment, source: 'lead' as const })),
    ].sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime());

    return presentDeal(deal, {
      activities,
      attachments,
      payments: deal.dealPayments.map((payment) => ({ ...payment, amount: Number(payment.amount) })),
      lostRequests: deal.dealLostRequests,
    });
  }

  async getAllDeals(tenantId: string, page = 1, limit = 10, filters: DealListFilters = {}, search?: string) {
    if (!this.prisma) throw new Error('Database client is required');
    const where: Prisma.LeadWhereInput = {
      tenantId,
      isDeal: true,
      ...(filters.stageId ? { stageId: filters.stageId } : {}),
      ...(filters.labelId ? { labelAssignments: { some: { tenantId, labelId: filters.labelId } } } : {}),
      ...(filters.assignedUserId ? { assignedUserId: filters.assignedUserId } : {}),
      ...(filters.paymentMethod ? { paymentMethod: filters.paymentMethod } : {}),
      ...(filters.bankName ? { bankName: filters.bankName } : {}),
      ...(filters.projectId ? { unit: { is: { variant: { is: { productId: filters.projectId } } } } } : {}),
      ...(filters.startDate || filters.endDate
        ? { dealCreatedAt: { ...(filters.startDate ? { gte: filters.startDate } : {}), ...(filters.endDate ? { lte: filters.endDate } : {}) } }
        : {}),
      ...(search
        ? { OR: [
            { customer: { is: { firstName: { contains: search } } } },
            { customer: { is: { lastName: { contains: search } } } },
            { customer: { is: { phoneNumber: { contains: search } } } },
          ] }
        : {}),
    };
    const activeWhere: Prisma.LeadWhereInput = { AND: [where, ACTIVE_DEAL_STATUS] };
    const [data, total, summary, lastActivities] = await Promise.all([
      this.prisma.lead.findMany({ where: activeWhere, skip: (page - 1) * limit, take: limit, include: LIST_INCLUDE, orderBy: { dealCreatedAt: 'desc' } }),
      this.prisma.lead.count({ where: activeWhere }),
      this.prisma.lead.findMany({ where, select: { expectedAmount: true, amount: true, status: { select: { isClosingStatus: true, isFailedStatus: true } } } }),
      this.prisma.dealActivity.groupBy({ by: ['dealId'], where: { tenantId, deal: activeWhere }, _max: { createdAt: true } }),
    ]);
    const lastByDeal = new Map(lastActivities.map((row) => [row.dealId, row._max.createdAt]));
    const totals = summary.reduce((acc, deal) => {
      const amount = Number(deal.amount ?? 0);
      const expected = Number(deal.expectedAmount ?? deal.amount ?? 0);
      acc.totalDeals++;
      if (deal.status?.isClosingStatus) {
        acc.wonDeals++;
        acc.wonValue += amount;
      } else if (deal.status?.isFailedStatus) {
        acc.lostDeals++;
        acc.lostValue += amount;
      } else {
        acc.openDeals++;
        acc.estimatedValue += expected;
      }
      return acc;
    }, { totalDeals: 0, openDeals: 0, estimatedValue: 0, wonDeals: 0, wonValue: 0, lostDeals: 0, lostValue: 0 });
    return {
      data: data.map((deal) => presentDeal(deal, {
        attachments: deal.dealAttachments,
        labels: deal.labelAssignments.map((assignment) => assignment.label),
        lastActivity: deal.dealActivities?.[0] ?? null,
        lastActivityAt: lastByDeal.get(deal.id) ?? deal.dealCreatedAt ?? deal.createdAt,
      })),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
      summary: totals,
    };
  }

  async updateDeal(id: string, dto: UpdateDealDTO, tenantId?: string, actorId?: string) {
    const before = await this.getDeal(id, tenantId);
    if (!tenantId) throw new Error('Tenant context missing');
    await this.validateRelations(dto, tenantId);
    const beforeRow = before as Record<string, unknown>;
    if (dto.leadId !== undefined && dto.leadId !== (beforeRow.leadId ?? null)) {
      throw new Error('Invalid leadId: a Deal cannot move to another Lead');
    }
    if (dto.stageId !== undefined && dto.stageId !== beforeRow.stageId) {
      throw new Error('Use the Deal stage transition workflow to change stage');
    }
    if (dto.statusId !== undefined && dto.statusId !== beforeRow.statusId) {
      throw new Error('Deal status can only change through its workflow');
    }
    const data: Prisma.LeadUncheckedUpdateInput = {};
    const fields: (keyof UpdateDealDTO)[] = ['amount', 'assignedUserId', 'dealType', 'expectedAmount', 'currency', 'expectedClosingDate', 'unitId', 'paymentMethod', 'bankName', 'financingBankId'];
    for (const key of fields) if (dto[key] !== undefined) (data as Record<string, unknown>)[key] = dto[key];
    if (this.prisma && (dto.customValues !== undefined || dto.notes !== undefined)) {
      // Custom field dan Catatan mengikuti versi template Deal saat Deal dibuat.
      const row = await this.prisma.lead.findFirst({
        where: { id: String(beforeRow.id), tenantId },
        select: { dealFormTemplateVersionId: true },
      });
      const form = await new DealFormUseCase(this.prisma).valuesForUpdate(
        tenantId,
        { dealFormTemplateVersionId: row?.dealFormTemplateVersionId ?? null },
        { customValues: dto.customValues, notes: dto.notes },
        actorId
      );
      if (form.customValues !== undefined) data.dealCustomValues = form.customValues as Prisma.InputJsonValue;
      if ('notes' in form) data.dealNotes = form.notes;
      // Deal lama tanpa versi: mulai memakai versi yang dipakai validasi ini.
      if (!row?.dealFormTemplateVersionId) data.dealFormTemplateVersionId = form.versionId;
    } else if (dto.notes !== undefined) {
      data.dealNotes = dto.notes;
    }
    if (dto.paymentMethod === 'CASH') {
      data.bankName = null;
      data.financingBankId = null;
    }
    if (dto.bankName !== undefined && dto.bankName !== null) data.bankName = dto.bankName.trim() || null;
    if (dto.financingBankId) {
      const bank = await this.prisma?.financingBank.findFirst({ where: { id: dto.financingBankId, tenantId }, select: { name: true } });
      if (bank) data.bankName = bank.name;
    } else if (dto.financingBankId === null) {
      data.bankName = null;
    }
    if (!this.prisma) return this.dealRepository.update(id, data);
    const changes: Record<string, { old: unknown; new: unknown }> = {};
    for (const [key, newValue] of Object.entries(data)) {
      const apiKey = key === 'dealNotes' ? 'notes' : key === 'dealCustomValues' ? 'customValues' : key;
      const oldValue = beforeRow[apiKey];
      if (oldValue !== newValue) changes[apiKey] = { old: oldValue ?? null, new: newValue ?? null };
    }
    if (dto.unitId) await expireOverdueReservations(this.prisma, tenantId);
    return this.prisma.$transaction(async (tx) => {
      const current = await lockDeal(tx, id, tenantId);
      const updated = await tx.lead.update({ where: { id: current.id }, data, include: DEAL_LEAD_INCLUDE });
      if (updated.unitId && updated.unitId !== current.unitId) await assertUnitSellable(tx, tenantId, updated.unitId);
      if (current.unitClaimed && updated.unitId && (updated.unitId !== current.unitId || Number(updated.amount ?? 0) !== Number(current.amount ?? 0))) {
        await assertDealPrice(tx, tenantId, updated.unitId, Number(updated.amount ?? 0));
      }
      await syncDealUnit(tx, tenantId, current, updated, actorId);
      if (Object.keys(changes).length > 0) {
        await tx.auditLog.create({ data: { tenantId, entityId: current.id, entityType: 'deal', actorId: actorId ?? null, action: 'update', changes: changes as Prisma.InputJsonValue } });
      }
      return presentDeal(updated);
    }, { isolationLevel: 'ReadCommitted' });
  }

  async deleteDeal(id: string, tenantId?: string) {
    const deal = await this.getDeal(id, tenantId);
    if (!tenantId) throw new Error('Tenant context missing');
    if (!this.prisma) return this.dealRepository.delete(id);
    await this.prisma.$transaction(async (tx) => {
      const current = await lockDeal(tx, id, tenantId);
      await syncDealUnit(tx, tenantId, current, null);
      await tx.record.updateMany({ where: { dealId: current.id, deal: { tenantId } }, data: { dealId: null } });
      await Promise.all([
        tx.attachment.deleteMany({ where: { dealId: current.id, tenantId } }),
        tx.dealActivity.deleteMany({ where: { dealId: current.id, tenantId } }),
        tx.dealPayment.deleteMany({ where: { dealId: current.id, tenantId } }),
        tx.dealLostRequest.deleteMany({ where: { dealId: current.id, tenantId } }),
      ]);
      const restored = await restoredLeadState(tx, tenantId, current.preDealState);
      const demoted = await tx.lead.updateMany({
        where: { id: current.id, tenantId, isDeal: true },
        data: {
          ...restored,
          isDeal: false,
          converted: false,
          convertedDate: null,
          preDealState: Prisma.DbNull,
          refCode: null,
          dealType: null,
          expectedAmount: null,
          amount: null,
          currency: 'USD',
          expectedClosingDate: null,
          closingDate: null,
          lostReason: null,
          lostNotes: null,
          unitId: null,
          unitClaimed: false,
          paymentMethod: 'CASH',
          bankName: null,
          dealNotes: null,
          financingBankId: null,
          dealCreatedAt: null,
          confirmedAt: null,
          dealEvidenceGrandfatheredStageIds: Prisma.DbNull,
        },
      });
      if (demoted.count !== 1) throw new Error('Deal not found');
    }, { isolationLevel: 'ReadCommitted' });
    return deal;
  }
}
