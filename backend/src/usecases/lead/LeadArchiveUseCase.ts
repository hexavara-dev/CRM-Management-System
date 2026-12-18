import type { Prisma, PrismaClient } from '@prisma/client';
import { archiveCategorySelect } from '../crm/LeadArchiveCategoryUseCase.js';

/** Kategori dipilih lewat ID atau kode bawaan (NOT_RESPOND, INVALID, ...). */
type CategoryRef = string;
type CategoryInput = { category: CategoryRef; reason?: string | null };

type Filters = {
  page: number; limit: number; search?: string | undefined; category?: CategoryRef | undefined;
  projectId?: string | undefined; sourceId?: string | undefined; assignedUserId?: string | undefined; from?: Date | undefined; to?: Date | undefined; direction: 'asc' | 'desc';
};

const userSelect = { id: true, name: true, email: true, role: true, createdAt: true } as const;
const include = {
  customer: { select: { firstName: true, lastName: true, phoneNumber: true } },
  project: { select: { id: true, name: true, code: true } },
  source: { select: { id: true, name: true, color: true } },
  stage: { select: { id: true, name: true, color: true } },
  assignedUser: { select: userSelect },
  archivedBy: { select: userSelect },
  archiveCategory: { select: archiveCategorySelect },
} satisfies Prisma.LeadInclude;

const isUuid = (value: string) => /^[0-9a-f-]{36}$/i.test(value);
const categoryWhere = (tenantId: string, ref: CategoryRef): Prisma.LeadArchiveCategoryWhereInput =>
  isUuid(ref) ? { tenantId, id: ref } : { tenantId, code: ref };

export class LeadArchiveUseCase {
  constructor(private prisma: PrismaClient) {}

  private scope(tenantId: string, role?: string, userId?: string): Prisma.LeadWhereInput {
    return { tenantId, isDeleted: false, ...(role && role !== 'owner' && userId ? { assignedUserId: userId } : {}) };
  }

  private async requireArchived(tx: Prisma.TransactionClient, id: string, tenantId: string, role?: string, userId?: string) {
    const lead = await tx.lead.findFirst({ where: { id, ...this.scope(tenantId, role, userId), archivedAt: { not: null } }, select: { id: true, customerId: true, archiveCategoryId: true, archiveReason: true, archiveCategory: { select: { code: true, isSystem: true } } } });
    if (!lead) throw new Error('Archived Lead not found');
    return lead;
  }

  private async history(tx: Prisma.TransactionClient, lead: { id: string; customerId: string }, tenantId: string, actorId: string | undefined, activityType: string, action: string, changes: Prisma.InputJsonValue) {
    await Promise.all([
      tx.leadActivity.create({ data: { tenantId, leadId: lead.id, customerId: lead.customerId, actorId: actorId ?? null, activityType } }),
      tx.auditLog.create({ data: { tenantId, entityId: lead.id, entityType: 'lead', actorId: actorId ?? null, action, changes } }),
    ]);
  }

  /** Kategori aktif non-sistem milik company yang boleh dipilih manual. */
  private async selectableCategory(db: Prisma.TransactionClient, tenantId: string, ref: CategoryRef) {
    const category = await db.leadArchiveCategory.findFirst({ where: categoryWhere(tenantId, ref), select: { id: true, code: true, name: true, isSystem: true, isActive: true } });
    if (!category) throw new Error('category must be a valid archive category');
    if (category.isSystem) throw new Error('Deal Lost is managed by the Lost Deal workflow');
    if (!category.isActive) throw new Error('category must be an active archive category');
    return category;
  }

  async list(tenantId: string, filters: Filters, role?: string, userId?: string) {
    const period = filters.from || filters.to ? { ...(filters.from ? { gte: filters.from } : {}), ...(filters.to ? { lte: filters.to } : {}) } : undefined;
    const where: Prisma.LeadWhereInput = {
      ...this.scope(tenantId, role, userId), archivedAt: { not: null, ...period },
      ...(filters.category ? { archiveCategory: { is: categoryWhere(tenantId, filters.category) } } : {}),
      ...(filters.projectId ? { projectId: filters.projectId } : {}),
      ...(filters.sourceId ? { sourceId: filters.sourceId } : {}),
      // Filter sales tidak boleh menimpa cakupan sales sendiri untuk non-owner; owner bebas memfilter.
      ...(filters.assignedUserId && !(role && role !== 'owner') ? { assignedUserId: filters.assignedUserId } : {}),
      ...(filters.search ? { OR: [
        { customer: { is: { firstName: { contains: filters.search } } } },
        { customer: { is: { lastName: { contains: filters.search } } } },
        { customer: { is: { phoneNumber: { contains: filters.search } } } },
      ] } : {}),
    };
    const summaryWhere = { ...this.scope(tenantId, role, userId), archivedAt: { not: null } };
    const [rows, total, groups, categories] = await Promise.all([
      this.prisma.lead.findMany({ where, include, orderBy: { archivedAt: filters.direction }, skip: (filters.page - 1) * filters.limit, take: filters.limit }),
      this.prisma.lead.count({ where }),
      this.prisma.lead.groupBy({ by: ['archiveCategoryId'], where: summaryWhere, _count: { _all: true } }),
      this.prisma.leadArchiveCategory.findMany({ where: { tenantId }, select: archiveCategorySelect, orderBy: [{ isSystem: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }] }),
    ]);
    const countById = new Map(groups.map((group) => [group.archiveCategoryId, group._count._all]));
    const byCategory = categories.map((category) => ({ ...category, count: countById.get(category.id) ?? 0 }));
    // Ringkasan per kategori mengikuti urutan pengaturan Kategori Arsip.
    const summary = { total: groups.reduce((sum, group) => sum + group._count._all, 0), categories: byCategory };
    return { data: rows.map((row) => ({
      ...row,
      name: [row.customer.firstName, row.customer.lastName].filter(Boolean).join(' '), hasDeals: row.isDeal,
    })), meta: { total, page: filters.page, limit: filters.limit, totalPages: Math.ceil(total / filters.limit) }, summary };
  }

  async archive(id: string, tenantId: string, actorId: string | undefined, input: CategoryInput, role?: string) {
    return this.prisma.$transaction(async (tx) => {
      const lead = await tx.lead.findFirst({ where: { id, ...this.scope(tenantId, role, actorId), archivedAt: null }, select: { id: true, customerId: true } });
      if (!lead) throw new Error('Active Lead not found');
      const category = await this.selectableCategory(tx, tenantId, input.category);
      const archivedAt = new Date(); const reason = input.reason?.trim() || null;
      const updated = await tx.lead.update({ where: { id }, data: { archiveCategory: { connect: { id: category.id } }, archiveReason: reason, archivedAt, ...(actorId ? { archivedBy: { connect: { id: actorId } } } : {}) } });
      await this.history(tx, lead, tenantId, actorId, 'archive', 'archive', { category: category.code ?? category.name, categoryId: category.id, reason, archivedAt: archivedAt.toISOString() });
      return updated;
    });
  }

  private async reactivateInTransaction(tx: Prisma.TransactionClient, id: string, tenantId: string, actorId?: string, role?: string) {
    const lead = await this.requireArchived(tx, id, tenantId, role, actorId);
    if (lead.archiveCategory?.isSystem) throw new Error('A Lead from a Lost Deal cannot be reactivated directly');
    const updated = await tx.lead.update({ where: { id }, data: { archiveCategory: { disconnect: true }, archiveReason: null, archivedAt: null, archivedBy: { disconnect: true } } });
    await this.history(tx, lead, tenantId, actorId, 'reactivation', 'reactivate', { category: lead.archiveCategory?.code ?? lead.archiveCategoryId, reason: lead.archiveReason });
    return updated;
  }

  async reactivate(id: string, tenantId: string, actorId?: string, role?: string) {
    return this.prisma.$transaction((tx) => this.reactivateInTransaction(tx, id, tenantId, actorId, role));
  }

  private async categoryInTransaction(tx: Prisma.TransactionClient, id: string, tenantId: string, actorId: string | undefined, input: CategoryInput, role?: string) {
    const lead = await this.requireArchived(tx, id, tenantId, role, actorId); const reason = input.reason?.trim() || null;
    if (lead.archiveCategory?.isSystem) throw new Error('Deal Lost is managed by the Lost Deal workflow');
    const category = await this.selectableCategory(tx, tenantId, input.category);
    const updated = await tx.lead.update({ where: { id }, data: { archiveCategory: { connect: { id: category.id } }, archiveReason: reason } });
    await this.history(tx, lead, tenantId, actorId, 'archive-category-change', 'archive-category-change', { oldCategory: lead.archiveCategory?.code ?? lead.archiveCategoryId, newCategory: category.code ?? category.name, newCategoryId: category.id, oldReason: lead.archiveReason, newReason: reason });
    return updated;
  }

  async changeCategory(id: string, tenantId: string, actorId: string | undefined, input: CategoryInput, role?: string) {
    return this.prisma.$transaction((tx) => this.categoryInTransaction(tx, id, tenantId, actorId, input, role));
  }

  async permanentDelete(ids: string[], tenantId: string, role?: string, userId?: string) {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.lead.findMany({ where: { id: { in: ids }, ...this.scope(tenantId, role, userId), archivedAt: { not: null } }, select: { id: true } });
      if (rows.length !== ids.length) throw new Error('One or more archived Leads were not found');
      const linkedDealCount = await tx.lead.count({ where: { tenantId, id: { in: ids }, isDeal: true } });
      if (linkedDealCount > 0) {
        throw new Error('Lead with an existing Deal cannot be permanently deleted');
      }
      await tx.lead.deleteMany({ where: { id: { in: ids }, tenantId, archivedAt: { not: null } } });
      return { count: rows.length };
    });
  }

  async bulkReactivate(ids: string[], tenantId: string, actorId?: string, role?: string) {
    return this.prisma.$transaction(async (tx) => { for (const id of ids) await this.reactivateInTransaction(tx, id, tenantId, actorId, role); return { count: ids.length }; });
  }

  async bulkChangeCategory(ids: string[], tenantId: string, actorId: string | undefined, input: CategoryInput, role?: string) {
    return this.prisma.$transaction(async (tx) => { for (const id of ids) await this.categoryInTransaction(tx, id, tenantId, actorId, input, role); return { count: ids.length }; });
  }
}
