import { randomUUID } from 'crypto';
import type { DealPaymentMethod, Prisma, PrismaClient } from '@prisma/client';
import { localStorage } from '../../infrastructure/storage/localStorage.js';
import { toDateValue, todayInPriceZone } from '../pricing/priceRules.js';
import { expireOverdueReservations } from '../reservation/reservationStatus.js';
import { ensureDealReservation } from './dealReservation.js';
import { checkDealDocuments, type DealDocumentInput } from './dealDocuments.js';
import { assertDealPrice, assertUnitSellable } from './dealUnit.js';
import { LeadFormSubmissionUseCase, type LeadFormSubmission } from '../crm/LeadFormSubmissionUseCase.js';
import { DealFormUseCase } from '../crm/DealFormUseCase.js';
import { DEAL_LEAD_INCLUDE, preDealStateOf, presentDeal } from './dealLead.js';

export type CreateDealInput = {
  leadId: string;
  unitId: string;
  amount: number;
  paymentMethod: DealPaymentMethod;
  financingBankId?: string | null;
  /** YYYY-MM-DD */
  expectedClosingDate: string;
  notes?: string | null;
  documents: DealDocumentInput[];
  /** Versi template form Deal yang dibuka; kosong = versi default saat ini. */
  templateVersionId?: string | null;
  /** Isian custom field template Deal. */
  customValues?: Record<string, unknown>;
};

export type DealCreator = { tenantId: string; userId: string; role: string };
type DealLead = {
  id: string;
  customerId: string;
  assignedUserId: string | null;
  sourceId: string | null;
  stageId: string | null;
  statusId: string | null;
  type: string | null;
  evidenceGrandfatheredStageIds: Prisma.JsonValue | null;
};
type CreateInTransaction = { transaction?: Prisma.TransactionClient; lead?: DealLead; skipReservationExpiry?: boolean };

/** Lead yang boleh dibuatkan Deal oleh user: belum converted, tidak diarsipkan, dan dapat diakses. */
function openLead({ tenantId, userId, role }: DealCreator): Prisma.LeadWhereInput {
  return {
    tenantId,
    isDeleted: false,
    archivedAt: null,
    converted: false,
    isDeal: false,
    ...(role === 'owner' ? {} : { assignedUserId: userId }),
  };
}

/** Membuat Deal dari Lead yang sudah ada (Tambah Deal). */
export class CreateDealUseCase {
  constructor(
    private prisma: PrismaClient,
    private storage: Pick<typeof localStorage, 'upload' | 'remove' | 'getPublicUrl'> = localStorage,
    private dealForm: Pick<DealFormUseCase, 'valuesForCreate' | 'lockVersion'> = new DealFormUseCase(prisma)
  ) {}

  async leadOptions(creator: DealCreator, filters: { search?: string; page: number; limit: number }) {
    const where: Prisma.LeadWhereInput = {
      ...openLead(creator),
      ...(filters.search
        ? {
            customer: {
              is: {
                OR: [
                  { firstName: { contains: filters.search } },
                  { lastName: { contains: filters.search } },
                  { email: { contains: filters.search } },
                  { phoneNumber: { contains: filters.search } },
                ],
              },
            },
          }
        : {}),
    };
    const project = { select: { id: true, name: true } } as const;
    const [rows, total] = await Promise.all([
      this.prisma.lead.findMany({
        where,
        select: {
          id: true,
          customer: { select: { firstName: true, lastName: true, email: true, phoneNumber: true } },
          project,
          interests: { select: { product: project }, orderBy: { createdAt: 'asc' }, take: 1 },
          labelAssignments: {
            select: { label: { select: { id: true, type: true, name: true, color: true, icon: true } } },
            orderBy: { createdAt: 'asc' },
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit,
      }),
      this.prisma.lead.count({ where }),
    ]);
    return {
      data: rows.map(({ id, customer, project: main, interests, labelAssignments }) => ({
        id,
        name: [customer.firstName, customer.lastName].filter(Boolean).join(' '),
        email: customer.email,
        phone: customer.phoneNumber,
        project: main ?? interests[0]?.product ?? null,
        labels: labelAssignments.map((item) => item.label),
      })),
      meta: { total, page: filters.page, limit: filters.limit, totalPages: Math.ceil(total / filters.limit) },
    };
  }

  private async bankOf(tenantId: string, input: CreateDealInput) {
    if (input.paymentMethod === 'CASH') {
      if (input.financingBankId) throw new Error('Invalid bank: it must be empty for cash payment');
      return null;
    }
    if (!input.financingBankId) throw new Error('Bank is required for KPR payment');
    const bank = await this.prisma.financingBank.findFirst({
      where: { id: input.financingBankId, tenantId, isActive: true },
      select: { id: true, name: true },
    });
    if (!bank) throw new Error('Financing bank not found');
    return bank;
  }

  async create(creator: DealCreator, input: CreateDealInput, files: Express.Multer.File[] = [], options: CreateInTransaction = {}) {
    const { tenantId, userId, role } = creator;
    if (input.expectedClosingDate < todayInPriceZone()) {
      throw new Error('Invalid expectedClosingDate: target closing tidak boleh sebelum hari ini');
    }
    const [lead, bank, stage, status] = await Promise.all([
      options.lead ?? this.prisma.lead.findFirst({
        where: { id: input.leadId, tenantId, isDeleted: false, ...(role === 'owner' ? {} : { assignedUserId: userId }) },
        select: {
          id: true,
          customerId: true,
          assignedUserId: true,
          sourceId: true,
          stageId: true,
          statusId: true,
          type: true,
          evidenceGrandfatheredStageIds: true,
        },
      }),
      this.bankOf(tenantId, input),
      this.prisma.stage.findFirst({
        where: { tenantId, entityType: 'deal', isDefaultStage: true, isActive: true },
        select: { id: true, evidences: { orderBy: { sortOrder: 'asc' } } },
      }),
      this.prisma.status.findFirst({
        where: { tenantId, type: 'deal', isDefaultStatus: true },
        select: { id: true },
      }),
    ]);
    if (!lead) throw new Error('Lead not found');
    if (!stage) throw new Error('No default Deal stage configured');
    if (!status) throw new Error('No default Deal status configured');
    const documents = checkDealDocuments(stage.evidences, input.paymentMethod, input.documents, files);
    const form = await this.dealForm.valuesForCreate(creator, input);
    if (!options.skipReservationExpiry) await expireOverdueReservations(this.prisma, tenantId);

    const dealId = lead.id;
    const refCode = `DEAL-${randomUUID().slice(0, 8).toUpperCase()}`;
    const stored = documents.map((item) => ({ ...item, path: `${tenantId}/deal/${dealId}/${randomUUID()}.${item.ext}` }));
    try {
      for (const item of stored) await this.storage.upload(item.path, item.file.buffer);

      const persist = async (tx: Prisma.TransactionClient) => {
        const convertedAt = new Date();
        const claimedLead = await tx.lead.updateMany({
          where: { ...openLead(creator), id: lead.id },
          data: {
            converted: true,
            convertedDate: convertedAt,
            isDeal: true,
            preDealState: preDealStateOf(lead),
            stageId: stage.id,
            statusId: status.id,
            refCode,
            dealType: lead.type,
            expectedAmount: input.amount,
            amount: input.amount,
            currency: 'IDR',
            expectedClosingDate: toDateValue(input.expectedClosingDate),
            unitId: input.unitId,
            unitClaimed: true,
            paymentMethod: input.paymentMethod,
            financingBankId: bank?.id ?? null,
            bankName: bank?.name ?? null,
            dealNotes: form.notes,
            dealFormTemplateVersionId: form.versionId,
            dealCustomValues: form.customValues as Prisma.InputJsonValue,
            dealCreatedAt: convertedAt,
          },
        });
        if (claimedLead.count !== 1) throw new Error('Lead already converted or archived (conflict)');

        await assertUnitSellable(tx, tenantId, input.unitId);
        await assertDealPrice(tx, tenantId, input.unitId, input.amount);
        // Unit yang sudah direservasi lead ini sendiri boleh dipakai; reservasinya dilanjutkan oleh Deal.
        const ownReservation = await tx.reservation.findFirst({
          where: { tenantId, leadId: lead.id, unitId: input.unitId, status: { in: ['ACTIVE', 'PAYMENT_PENDING'] } },
          select: { id: true },
        });
        const claimedUnit = await tx.productUnit.updateMany({
          where: { id: input.unitId, tenantId, status: ownReservation ? { in: ['RESERVED', 'BOOKED'] } : 'AVAILABLE' },
          data: { status: 'RESERVED' },
        });
        if (claimedUnit.count !== 1) throw new Error('Unit is not available');
        await ensureDealReservation(tx, { tenantId, dealId, unitId: input.unitId, status: 'ACTIVE', amount: input.amount, actorId: userId });
        await this.dealForm.lockVersion(tx, tenantId, form.versionId);

        if (stored.length) {
          await tx.attachment.createMany({
            data: stored.map(({ name, file, path }) => ({
              tenantId,
              dealId,
              documentName: name,
              documentStageId: stage.id,
              fileName: file.originalname.slice(0, 191),
              fileUrl: this.storage.getPublicUrl(path).publicUrl,
              fileType: file.mimetype,
              fileSize: file.size,
              uploadedById: userId,
            })),
          });
        }
        await tx.leadActivity.create({
          data: {
            tenantId,
            leadId: lead.id,
            actorId: userId,
            activityType: 'conversion',
            notes: { create: { tenantId, content: `Lead dikonversi menjadi Deal: ${refCode}` } },
          },
        });
        await tx.auditLog.create({
          data: {
            tenantId,
            entityId: dealId,
            entityType: 'deal',
            actorId: userId,
            action: 'deal_created',
            changes: { leadId: lead.id, unitId: input.unitId, stageId: stage.id, amount: input.amount },
          },
        });
        const deal = await tx.lead.findUniqueOrThrow({ where: { id: dealId }, include: DEAL_LEAD_INCLUDE });
        return presentDeal(deal);
      };
      // Klaim bersyarat sudah menjaga konflik; snapshot REPEATABLE READ justru menggagalkan yang kalah dengan error database.
      return options.transaction ? await persist(options.transaction) : await this.prisma.$transaction(persist, { isolationLevel: 'ReadCommitted' });
    } catch (error) {
      await this.storage.remove(stored.map((item) => item.path));
      throw error;
    }
  }

  /** Menyimpan Lead baru dan Deal pertamanya secara atomik; pembatalan dialog tidak menulis apa pun. */
  async createFromLeadForm(creator: DealCreator, leadInput: LeadFormSubmission, dealInput: Omit<CreateDealInput, 'leadId'>, files: Express.Multer.File[] = []) {
    await expireOverdueReservations(this.prisma, creator.tenantId);
    return this.prisma.$transaction(async (tx) => {
      const lead = await new LeadFormSubmissionUseCase(this.prisma).submitInTransaction(creator, leadInput, tx);
      const persistedLead = await tx.lead.findFirst({
        where: { id: lead.id, tenantId: creator.tenantId },
        select: {
          id: true,
          customerId: true,
          assignedUserId: true,
          sourceId: true,
          stageId: true,
          statusId: true,
          type: true,
          evidenceGrandfatheredStageIds: true,
        },
      });
      if (!persistedLead) throw new Error('Lead could not be created');
      return this.create(creator, { ...dealInput, leadId: persistedLead.id }, files, {
        transaction: tx,
        lead: persistedLead,
        skipReservationExpiry: true,
      });
    }, { isolationLevel: 'ReadCommitted' });
  }
}
