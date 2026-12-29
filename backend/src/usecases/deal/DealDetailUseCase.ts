import type {
  DealLostRequestStatus,
  DealPaymentStatus,
  DealPaymentType,
  Prisma,
  PrismaClient,
} from '@prisma/client';
import { dealLostCategoryId } from '../crm/LeadArchiveCategoryUseCase.js';
import { localStorage } from '../../infrastructure/storage/localStorage.js';
import { lockDeal, syncDealUnit } from './dealUnit.js';
import { dealLookup } from './dealLead.js';

export type DealActor = { tenantId: string; userId: string };

export type PaymentInput = {
  type: DealPaymentType;
  stageName: string;
  amount: number;
  status?: DealPaymentStatus;
  dueDate?: Date | null;
  paidAt?: Date | null;
  notes?: string | null;
};

const publicUser = { id: true, name: true, email: true } as const;

export type LostRequestListQuery = {
  status?: DealLostRequestStatus | undefined;
  search?: string | undefined;
  reason?: string | undefined;
  requestedById?: string | undefined;
  from?: Date | undefined;
  to?: Date | undefined;
  page: number;
  limit: number;
};

export class DealDetailUseCase {
  constructor(private prisma: PrismaClient, private storage: typeof localStorage = localStorage) {}

  private async requireDeal(dealId: string, tenantId: string) {
    const deal = await this.prisma.lead.findFirst({
      where: dealLookup(dealId, tenantId),
      select: { id: true, customerId: true, statusId: true, status: { select: { isFailedStatus: true } } },
    });
    if (!deal) throw new Error('Deal not found');
    return deal;
  }

  async history(dealId: string, tenantId: string) {
    const deal = await this.requireDeal(dealId, tenantId);
    return this.prisma.auditLog.findMany({
      where: { tenantId, entityId: deal.id, entityType: 'deal' },
      include: { actor: { select: publicUser } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async payments(dealId: string, tenantId: string) {
    const deal = await this.requireDeal(dealId, tenantId);
    const payments = await this.prisma.dealPayment.findMany({
      where: { tenantId, dealId: deal.id },
      include: { recordedBy: { select: publicUser } },
      orderBy: [{ type: 'asc' }, { createdAt: 'asc' }],
    });
    return payments.map((payment) => ({ ...payment, amount: Number(payment.amount) }));
  }

  async createPayment(dealId: string, actor: DealActor, input: PaymentInput) {
    const deal = await this.requireDeal(dealId, actor.tenantId);
    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.dealPayment.create({
        data: {
          tenantId: actor.tenantId,
          dealId: deal.id,
          type: input.type,
          stageName: input.stageName.trim(),
          amount: BigInt(input.amount),
          status: input.status ?? 'PENDING',
          dueDate: input.dueDate ?? null,
          paidAt: input.status === 'PAID' ? input.paidAt ?? new Date() : input.paidAt ?? null,
          notes: input.notes?.trim() || null,
          recordedById: actor.userId,
        },
        include: { recordedBy: { select: publicUser } },
      });
      await tx.auditLog.create({
        data: {
          tenantId: actor.tenantId,
          entityId: deal.id,
          entityType: 'deal',
          actorId: actor.userId,
          action: 'payment_added',
          changes: { paymentId: payment.id, stageName: payment.stageName, type: payment.type, amount: input.amount, status: payment.status },
        },
      });
      return { ...payment, amount: Number(payment.amount) };
    });
  }

  async updatePayment(
    dealId: string,
    paymentId: string,
    actor: DealActor,
    input: Partial<PaymentInput>
  ) {
    const deal = await this.requireDeal(dealId, actor.tenantId);
    const existing = await this.prisma.dealPayment.findFirst({
      where: { id: paymentId, dealId: deal.id, tenantId: actor.tenantId },
    });
    if (!existing) throw new Error('Deal payment not found');

    const status = input.status ?? existing.status;
    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.dealPayment.update({
        where: { id: paymentId },
        data: {
          ...(input.type !== undefined ? { type: input.type } : {}),
          ...(input.stageName !== undefined ? { stageName: input.stageName.trim() } : {}),
          ...(input.amount !== undefined ? { amount: BigInt(input.amount) } : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
          ...(input.dueDate !== undefined ? { dueDate: input.dueDate } : {}),
          ...(input.paidAt !== undefined
            ? { paidAt: input.paidAt }
            : status === 'PAID' && !existing.paidAt
              ? { paidAt: new Date() }
              : status !== 'PAID'
                ? { paidAt: null }
                : {}),
          ...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
        },
        include: { recordedBy: { select: publicUser } },
      });
      await tx.auditLog.create({
        data: {
          tenantId: actor.tenantId,
          entityId: deal.id,
          entityType: 'deal',
          actorId: actor.userId,
          action: 'payment_updated',
          changes: {
            paymentId,
            old: { stageName: existing.stageName, type: existing.type, amount: Number(existing.amount), status: existing.status },
            new: { stageName: payment.stageName, type: payment.type, amount: Number(payment.amount), status: payment.status },
          },
        },
      });
      return { ...payment, amount: Number(payment.amount) };
    });
  }

  async deletePayment(dealId: string, paymentId: string, actor: DealActor) {
    const deal = await this.requireDeal(dealId, actor.tenantId);
    const existing = await this.prisma.dealPayment.findFirst({
      where: { id: paymentId, dealId: deal.id, tenantId: actor.tenantId },
    });
    if (!existing) throw new Error('Deal payment not found');

    await this.prisma.$transaction(async (tx) => {
      await tx.dealPayment.delete({ where: { id: paymentId } });
      await tx.auditLog.create({
        data: {
          tenantId: actor.tenantId,
          entityId: deal.id,
          entityType: 'deal',
          actorId: actor.userId,
          action: 'payment_deleted',
          changes: { paymentId, stageName: existing.stageName, amount: Number(existing.amount) },
        },
      });
    });

    if (existing.evidenceFileUrl) {
      try {
        await this.storage.remove([this.storage.getFilePathFromPublicUrl(existing.evidenceFileUrl)]);
      } catch (error) {
        console.error('Failed to remove deleted payment evidence:', error);
      }
    }
  }

  async uploadPaymentEvidence(
    dealId: string,
    paymentId: string,
    actor: DealActor,
    file: Express.Multer.File
  ) {
    const deal = await this.requireDeal(dealId, actor.tenantId);
    const existing = await this.prisma.dealPayment.findFirst({
      where: { id: paymentId, dealId: deal.id, tenantId: actor.tenantId },
    });
    if (!existing) throw new Error('Deal payment not found');

    const safeOriginalName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    const filePath = `${actor.tenantId}/deal/${deal.id}/payments/${paymentId}/${Date.now()}_${safeOriginalName}`;
    await this.storage.upload(filePath, file.buffer);
    const { publicUrl } = this.storage.getPublicUrl(filePath);

    try {
      const payment = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.dealPayment.update({
          where: { id: paymentId },
          data: {
            evidenceFileName: file.originalname,
            evidenceFileUrl: publicUrl,
            evidenceFileType: file.mimetype,
          },
          include: { recordedBy: { select: publicUser } },
        });
        await tx.auditLog.create({
          data: {
            tenantId: actor.tenantId,
            entityId: deal.id,
            entityType: 'deal',
            actorId: actor.userId,
            action: 'payment_evidence_uploaded',
            changes: { paymentId, stageName: existing.stageName, fileName: file.originalname },
          },
        });
        return updated;
      });
      if (existing.evidenceFileUrl) {
        try {
          await this.storage.remove([this.storage.getFilePathFromPublicUrl(existing.evidenceFileUrl)]);
        } catch (error) {
          console.error('Failed to replace previous payment evidence:', error);
        }
      }
      return { ...payment, amount: Number(payment.amount) };
    } catch (error) {
      await this.storage.remove([filePath]);
      throw error;
    }
  }

  /** Daftar semua pengajuan Lost dalam tenant untuk halaman Lost Deals. */
  async listLostRequests(tenantId: string, query: LostRequestListQuery) {
    const search = query.search?.trim();
    const baseWhere = {
      tenantId,
      deal: { tenantId, isDeleted: false },
      ...(query.reason ? { reason: query.reason } : {}),
      ...(query.requestedById ? { requestedById: query.requestedById } : {}),
      ...(query.from || query.to
        ? { requestedAt: { ...(query.from ? { gte: query.from } : {}), ...(query.to ? { lte: query.to } : {}) } }
        : {}),
      ...(search
        ? {
            OR: [
              { reason: { contains: search } },
              { deal: { refCode: { contains: search } } },
              { deal: { customer: { firstName: { contains: search } } } },
              { deal: { customer: { lastName: { contains: search } } } },
              { deal: { customer: { phoneNumber: { contains: search } } } },
            ],
          }
        : {}),
    };
    const where = { ...baseWhere, ...(query.status ? { status: query.status } : {}) };

    const [rows, total, grouped, approvedDeals, reasonRows] = await Promise.all([
      this.prisma.dealLostRequest.findMany({
        where,
        include: {
          requestedBy: { select: publicUser },
          reviewedBy: { select: publicUser },
          deal: {
            select: {
              id: true,
              refCode: true,
              amount: true,
              expectedAmount: true,
              customer: { select: { id: true, firstName: true, lastName: true, phoneNumber: true } },
              assignedUser: { select: publicUser },
              stage: { select: { id: true, name: true, color: true } },
              unit: { select: { id: true, code: true, name: true, variant: { select: { product: { select: { id: true, name: true } } } } } },
            },
          },
        },
        orderBy: { requestedAt: 'desc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.dealLostRequest.count({ where }),
      // Ringkasan mengikuti filter selain status, agar kartu KPI tetap menunjukkan semua status.
      this.prisma.dealLostRequest.groupBy({ by: ['status'], where: baseWhere, _count: { _all: true } }),
      this.prisma.dealLostRequest.findMany({
        where: { ...baseWhere, status: 'APPROVED' },
        select: { deal: { select: { amount: true, expectedAmount: true } } },
      }),
      this.prisma.dealLostRequest.findMany({
        // Sama dengan daftar: abaikan pengajuan milik Deal yang sudah dihapus.
        where: { tenantId, deal: { tenantId, isDeleted: false } },
        distinct: ['reason'],
        select: { reason: true },
        orderBy: { reason: 'asc' },
      }),
    ]);

    const countOf = (status: DealLostRequestStatus) =>
      grouped.find((item) => item.status === status)?._count._all ?? 0;
    const moneyOf = (deal: { amount: unknown; expectedAmount: unknown } | null) =>
      Number(deal?.amount ?? deal?.expectedAmount ?? 0);

    return {
      data: rows.map((row) => ({
        ...row,
        deal: row.deal
          ? { ...row.deal, amount: row.deal.amount === null ? null : Number(row.deal.amount), expectedAmount: row.deal.expectedAmount === null ? null : Number(row.deal.expectedAmount) }
          : null,
      })),
      total,
      page: query.page,
      limit: query.limit,
      summary: {
        pending: countOf('PENDING'),
        approved: countOf('APPROVED'),
        rejected: countOf('REJECTED'),
        lostValue: approvedDeals.reduce((sum, item) => sum + moneyOf(item.deal), 0),
      },
      reasons: reasonRows.map((item) => item.reason),
    };
  }

  async lostRequests(dealId: string, tenantId: string) {
    const deal = await this.requireDeal(dealId, tenantId);
    return this.prisma.dealLostRequest.findMany({
      where: { tenantId, dealId: deal.id },
      include: {
        requestedBy: { select: publicUser },
        reviewedBy: { select: publicUser },
      },
      orderBy: { requestedAt: 'desc' },
    });
  }

  /**
   * Menandai Deal Lost langsung (tanpa approval): sales cukup mengisi alasan dan kronologi.
   * Catatan pengajuan tetap disimpan sebagai riwayat di Lost Deals dengan status APPROVED.
   */
  async requestLost(dealId: string, actor: DealActor, reason: string, chronology: string) {
    const deal = await this.requireDeal(dealId, actor.tenantId);
    if (deal.status?.isFailedStatus) throw new Error('Deal is already Lost');
    const lostStatus = await this.prisma.status.findFirst({
      where: { tenantId: actor.tenantId, type: 'deal', isFailedStatus: true },
      select: { id: true },
    });
    if (!lostStatus) throw new Error('No Lost Deal status configured');

    return this.prisma.$transaction(async (tx) => {
      // Pengajuan lama yang masih menunggu verifikasi digantikan oleh penandaan langsung ini.
      await tx.dealLostRequest.updateMany({
        where: { tenantId: actor.tenantId, dealId: deal.id, status: 'PENDING' },
        data: { status: 'REJECTED', activeGuard: null, reviewedById: actor.userId, reviewedAt: new Date(), reviewNotes: 'Digantikan oleh penandaan Lost langsung.' },
      });
      const now = new Date();
      const request = await tx.dealLostRequest.create({
        data: {
          tenantId: actor.tenantId,
          dealId: deal.id,
          reason: reason.trim(),
          chronology: chronology.trim(),
          previousStatusId: deal.statusId,
          requestedById: actor.userId,
          status: 'APPROVED',
          activeGuard: null,
          reviewedById: actor.userId,
          reviewedAt: now,
        },
      });
      await this.applyLost(tx, deal.id, actor, lostStatus.id, request.reason, request.chronology);
      await tx.dealActivity.create({
        data: {
          tenantId: actor.tenantId,
          dealId: deal.id,
          actorId: actor.userId,
          activityType: 'lost_approved',
          notes: { create: { tenantId: actor.tenantId, content: `Deal ditandai Lost: ${request.reason}` } },
        },
      });
      await tx.auditLog.create({
        data: {
          tenantId: actor.tenantId,
          entityId: deal.id,
          entityType: 'deal',
          actorId: actor.userId,
          action: 'lost_approved',
          changes: { requestId: request.id, reason: request.reason, status: 'APPROVED', direct: true },
        },
      });
      return tx.dealLostRequest.findUniqueOrThrow({
        where: { id: request.id },
        include: { requestedBy: { select: publicUser }, reviewedBy: { select: publicUser } },
      });
    }, { isolationLevel: 'ReadCommitted' });
  }

  /**
   * Pengajuan Lost lama (sebelum Lost langsung) yang masih PENDING dijadikan Lost seperti Lost langsung:
   * pengajuan menjadi APPROVED atas nama pengaju, Deal berstatus Lost, unit dilepas, Lead diarsipkan.
   * Setiap pengajuan diproses dalam transaksi sendiri; yang gagal dilaporkan tanpa menghentikan sisanya.
   * Tanpa `apply` hanya mengembalikan daftar yang akan diproses.
   */
  async finalizeLegacyLostRequests(options: { apply: boolean; tenantId?: string }) {
    const pending = await this.prisma.dealLostRequest.findMany({
      where: { status: 'PENDING', ...(options.tenantId ? { tenantId: options.tenantId } : {}) },
      select: {
        id: true,
        tenantId: true,
        dealId: true,
        reason: true,
        chronology: true,
        requestedById: true,
        deal: { select: { refCode: true, status: { select: { isFailedStatus: true } } } },
      },
      orderBy: { requestedAt: 'asc' },
    });
    const results: Array<{ requestId: string; deal: string | null; outcome: 'lost' | 'already-lost' | 'pending' | 'failed'; error?: string }> = [];
    for (const request of pending) {
      const deal = request.deal?.refCode ?? null;
      const alreadyLost = Boolean(request.deal?.status?.isFailedStatus);
      if (!options.apply) {
        results.push({ requestId: request.id, deal, outcome: 'pending' });
        continue;
      }
      const actor: DealActor = { tenantId: request.tenantId, userId: request.requestedById };
      try {
        const lostStatus = alreadyLost
          ? null
          : await this.prisma.status.findFirst({
              where: { tenantId: request.tenantId, type: 'deal', isFailedStatus: true },
              select: { id: true },
            });
        if (!alreadyLost && !lostStatus) throw new Error('Belum ada status Deal Lost.');
        await this.prisma.$transaction(async (tx) => {
          const claimed = await tx.dealLostRequest.updateMany({
            where: { id: request.id, tenantId: request.tenantId, status: 'PENDING' },
            data: {
              status: 'APPROVED',
              activeGuard: null,
              reviewedById: request.requestedById,
              reviewedAt: new Date(),
              reviewNotes: 'Disetujui otomatis: Lost Deal kini dicatat langsung tanpa verifikasi.',
            },
          });
          if (claimed.count !== 1) throw new Error('Pengajuan sudah diproses.');
          if (lostStatus) await this.applyLost(tx, request.dealId, actor, lostStatus.id, request.reason, request.chronology);
          await tx.dealActivity.create({
            data: {
              tenantId: request.tenantId,
              dealId: request.dealId,
              actorId: request.requestedById,
              activityType: 'lost_approved',
              notes: { create: { tenantId: request.tenantId, content: `Deal ditandai Lost: ${request.reason}` } },
            },
          });
          await tx.auditLog.create({
            data: {
              tenantId: request.tenantId,
              entityId: request.dealId,
              entityType: 'deal',
              actorId: request.requestedById,
              action: 'lost_approved',
              changes: { requestId: request.id, reason: request.reason, status: 'APPROVED', legacyFinalized: true },
            },
          });
        }, { isolationLevel: 'ReadCommitted' });
        results.push({ requestId: request.id, deal, outcome: alreadyLost ? 'already-lost' : 'lost' });
      } catch (error) {
        results.push({ requestId: request.id, deal, outcome: 'failed', error: error instanceof Error ? error.message : String(error) });
      }
    }
    return results;
  }

  /** Status Lost, lepas unit, dan arsipkan Lead ke kategori sistem Deal Lost. */
  private async applyLost(tx: Prisma.TransactionClient, dealId: string, actor: DealActor, lostStatusId: string, reason: string, chronology: string) {
    // Deal Lost tidak lagi memegang unit.
    await syncDealUnit(tx, actor.tenantId, await lockDeal(tx, dealId, actor.tenantId), null);
    await tx.lead.update({
      where: { id: dealId },
      data: { statusId: lostStatusId, lostReason: reason, lostNotes: chronology, closingDate: new Date() },
    });
    const lead = await tx.lead.findFirst({
      where: { id: dealId, tenantId: actor.tenantId, isDeleted: false },
      select: { id: true, customerId: true, archivedAt: true },
    });
    if (!lead) return;
    const archivedAt = lead.archivedAt ?? new Date();
    await tx.lead.update({
      where: { id: lead.id },
      data: {
        archiveCategoryId: await dealLostCategoryId(tx, actor.tenantId),
        archiveReason: reason.slice(0, 500),
        archivedAt,
        archivedById: actor.userId,
      },
    });
    await tx.leadActivity.create({
      data: {
        tenantId: actor.tenantId,
        leadId: lead.id,
        customerId: lead.customerId,
        actorId: actor.userId,
        activityType: 'archive',
        notes: { create: { tenantId: actor.tenantId, content: `Diarsipkan karena Deal Lost: ${reason}` } },
      },
    });
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        entityId: lead.id,
        entityType: 'lead',
        actorId: actor.userId,
        action: 'archive',
        changes: { category: 'DEAL_LOST', reason, dealId, archivedAt: archivedAt.toISOString() },
      },
    });
  }

  async reviewLost(
    dealId: string,
    requestId: string,
    actor: DealActor,
    decision: Extract<DealLostRequestStatus, 'APPROVED' | 'REJECTED'>,
    reviewNotes?: string
  ) {
    const deal = await this.requireDeal(dealId, actor.tenantId);
    const request = await this.prisma.dealLostRequest.findFirst({
      where: { id: requestId, dealId: deal.id, tenantId: actor.tenantId, status: 'PENDING' },
    });
    if (!request) throw new Error('Pending Lost request not found');
    if (request.requestedById === actor.userId) {
      throw new Error('Lost request cannot be reviewed by its requester');
    }

    const lostStatus =
      decision === 'APPROVED'
        ? await this.prisma.status.findFirst({
            where: { tenantId: actor.tenantId, type: 'deal', isFailedStatus: true },
            select: { id: true },
          })
        : null;
    if (decision === 'APPROVED' && !lostStatus) {
      throw new Error('No Lost Deal status configured');
    }

    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.dealLostRequest.updateMany({
        where: { id: requestId, dealId: deal.id, tenantId: actor.tenantId, status: 'PENDING' },
        data: {
          status: decision,
          activeGuard: null,
          reviewedById: actor.userId,
          reviewedAt: new Date(),
          reviewNotes: reviewNotes?.trim() || null,
        },
      });
      if (claimed.count !== 1) throw new Error('Lost request conflict');

      if (decision === 'APPROVED') {
        await this.applyLost(tx, deal.id, actor, lostStatus!.id, request.reason, request.chronology);
      }

      await tx.dealActivity.create({
        data: {
          tenantId: actor.tenantId,
          dealId: deal.id,
          actorId: actor.userId,
          activityType: decision === 'APPROVED' ? 'lost_approved' : 'lost_rejected',
          notes: {
            create: {
              tenantId: actor.tenantId,
              content:
                decision === 'APPROVED'
                  ? 'Pengajuan Lost disetujui.'
                  : `Pengajuan Lost ditolak${reviewNotes?.trim() ? `: ${reviewNotes.trim()}` : '.'}`,
            },
          },
        },
      });
      await tx.auditLog.create({
        data: {
          tenantId: actor.tenantId,
          entityId: deal.id,
          entityType: 'deal',
          actorId: actor.userId,
          action: decision === 'APPROVED' ? 'lost_approved' : 'lost_rejected',
          changes: { requestId, status: decision, reviewNotes: reviewNotes?.trim() || null },
        },
      });

      return tx.dealLostRequest.findUniqueOrThrow({
        where: { id: requestId },
        include: { requestedBy: { select: publicUser }, reviewedBy: { select: publicUser } },
      });
    }, { isolationLevel: 'ReadCommitted' });
  }
}
