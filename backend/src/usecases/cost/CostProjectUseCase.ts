import type { CostProjectStatus, Prisma, PrismaClient } from '@prisma/client';
import { COST_ONLY_ROLES } from '../auth/defaultRolePermissions.js';

export type CostProjectInput = {
  name?: string;
  description?: string | null;
  location?: string | null;
  budget?: number;
  startDate?: Date;
  endDate?: Date;
  status?: CostProjectStatus;
  isTerminByProgress?: boolean;
};

export type CostProjectFilters = {
  page: number;
  limit: number;
  search?: string | undefined;
  status?: CostProjectStatus | undefined;
};

/**
 * Siapa yang memanggil. `canManage` (cost.projects.manage) melihat semua proyek company;
 * selain itu hanya proyek tempat user menjadi anggota.
 */
export type CostProjectActor = { tenantId: string; userId: string; canManage: boolean };

const MEMBER_ROLES: readonly string[] = COST_ONLY_ROLES;

const DETAIL_INCLUDE = {
  createdBy: { select: { id: true, name: true, email: true } },
  members: {
    orderBy: { assignedAt: 'asc' },
    select: { id: true, assignedAt: true, user: { select: { id: true, name: true, email: true, role: true, isActive: true } } },
  },
  categories: {
    orderBy: [{ selectedAt: 'asc' }, { category: { name: 'asc' } }],
    select: { id: true, selectedAt: true, category: { select: { id: true, name: true, costType: true, isActive: true } } },
  },
} satisfies Prisma.CostProjectInclude;

/**
 * Proyek konstruksi Cost Management, anggota proyek, dan pemilihan kategori CBS.
 * Proyek company lain dan proyek yang tidak boleh dilihat dianggap tidak ada (404).
 */
export class CostProjectUseCase {
  constructor(private prisma: PrismaClient) {}

  async list(actor: CostProjectActor, filters: CostProjectFilters) {
    const access = this.accessWhere(actor);
    const search = filters.search?.trim();
    const where: Prisma.CostProjectWhereInput = {
      ...access,
      ...(filters.status ? { status: filters.status } : {}),
      ...(search ? { OR: [{ name: { contains: search } }, { location: { contains: search } }] } : {}),
    };
    const [data, total, groups] = await Promise.all([
      this.prisma.costProject.findMany({
        where,
        orderBy: [{ startDate: 'desc' }, { name: 'asc' }, { id: 'asc' }],
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit,
        include: { _count: { select: { members: true, categories: true } } },
      }),
      this.prisma.costProject.count({ where }),
      this.prisma.costProject.groupBy({ by: ['status'], where: access, _count: { _all: true }, _sum: { budget: true } }),
    ]);
    const byStatus: Partial<Record<CostProjectStatus, number>> = {};
    let totalBudget = 0;
    let totalProjects = 0;
    for (const group of groups) {
      byStatus[group.status] = group._count._all;
      totalProjects += group._count._all;
      totalBudget += Number(group._sum.budget ?? 0);
    }
    return {
      data,
      meta: { total, page: filters.page, limit: filters.limit, totalPages: Math.max(1, Math.ceil(total / filters.limit)) },
      summary: { totalProjects, totalBudget, byStatus },
    };
  }

  async detail(actor: CostProjectActor, id: string) {
    const project = await this.prisma.costProject.findFirst({ where: { id, ...this.accessWhere(actor) }, include: DETAIL_INCLUDE });
    if (!project) throw new Error('Proyek not found');
    return project;
  }

  async create(actor: CostProjectActor, input: CostProjectInput) {
    this.assertManager(actor);
    const { name, startDate, endDate } = input;
    if (!name || !startDate || !endDate) throw new Error('Invalid project: nama, tanggal mulai, dan tanggal selesai wajib diisi');
    this.assertDateRange(startDate, endDate);
    await this.assertUniqueName(actor.tenantId, name);
    const created = await this.prisma.costProject.create({
      data: { ...input, name, startDate, endDate, tenantId: actor.tenantId, createdById: actor.userId },
    });
    return this.detail(actor, created.id);
  }

  async update(actor: CostProjectActor, id: string, input: CostProjectInput) {
    this.assertManager(actor);
    const existing = await this.findOwned(actor.tenantId, id);
    this.assertDateRange(input.startDate ?? existing.startDate, input.endDate ?? existing.endDate);
    if (input.name !== undefined) await this.assertUniqueName(actor.tenantId, input.name, id);
    await this.prisma.costProject.update({ where: { id }, data: input });
    return this.detail(actor, id);
  }

  /** Anggota dan pilihan CBS ikut terhapus (cascade). Proyek yang sudah punya WBS, pemasukan, atau pengeluaran tidak bisa dihapus. */
  async remove(actor: CostProjectActor, id: string) {
    this.assertManager(actor);
    await this.findOwned(actor.tenantId, id);
    const wbsCount = await this.prisma.costWbsItem.count({ where: { projectId: id } });
    if (wbsCount > 0) throw new Error(`Conflict: proyek sudah memiliki ${wbsCount} pekerjaan WBS, hapus WBS terlebih dahulu`);
    const costOutCount = await this.prisma.costOut.count({ where: { projectId: id } });
    if (costOutCount > 0) throw new Error(`Conflict: proyek sudah memiliki ${costOutCount} pengeluaran, hapus pengeluaran terlebih dahulu`);
    const costInCount = await this.prisma.costIn.count({ where: { projectId: id } });
    if (costInCount > 0) throw new Error(`Conflict: proyek sudah memiliki ${costInCount} pemasukan, hapus pemasukan terlebih dahulu`);
    await this.prisma.costProject.delete({ where: { id } });
    return { message: 'Proyek deleted' };
  }

  /** User aktif company yang bisa ditugaskan: Project Manager dan Mandor. */
  async memberOptions(actor: CostProjectActor) {
    this.assertManager(actor);
    return this.prisma.user.findMany({
      where: { tenantId: actor.tenantId, isActive: true, role: { in: [...MEMBER_ROLES] } },
      orderBy: [{ name: 'asc' }, { email: 'asc' }],
      select: { id: true, name: true, email: true, role: true },
    });
  }

  /** Mengganti seluruh anggota proyek. Anggota lama tetap dicatat dengan waktu penugasan aslinya. */
  async setMembers(actor: CostProjectActor, id: string, userIds: string[]) {
    this.assertManager(actor);
    await this.findOwned(actor.tenantId, id);
    const ids = [...new Set(userIds)];
    if (ids.length > 0) {
      const valid = await this.prisma.user.findMany({
        where: { id: { in: ids }, tenantId: actor.tenantId, isActive: true, role: { in: [...MEMBER_ROLES] } },
        select: { id: true },
      });
      if (valid.length !== ids.length) throw new Error('Invalid members: pilih Project Manager atau Mandor aktif di company ini');
    }
    await this.prisma.$transaction([
      this.prisma.costProjectMember.deleteMany({ where: { projectId: id, userId: { notIn: ids } } }),
      this.prisma.costProjectMember.createMany({
        data: ids.map((userId) => ({ projectId: id, userId, assignedById: actor.userId })),
        skipDuplicates: true,
      }),
    ]);
    return this.detail(actor, id);
  }

  /** Mengganti kategori CBS proyek. Kategori nonaktif hanya boleh bila sudah terpilih sebelumnya. */
  async setCategories(actor: CostProjectActor, id: string, categoryIds: string[]) {
    this.assertManager(actor);
    await this.findOwned(actor.tenantId, id);
    const ids = [...new Set(categoryIds)];
    if (ids.length > 0) {
      const current = await this.prisma.costProjectCategory.findMany({ where: { projectId: id }, select: { categoryId: true } });
      const valid = await this.prisma.costCategory.findMany({
        where: {
          id: { in: ids },
          tenantId: actor.tenantId,
          OR: [{ isActive: true }, { id: { in: current.map((row) => row.categoryId) } }],
        },
        select: { id: true },
      });
      if (valid.length !== ids.length) throw new Error('Invalid categories: pilih kategori CBS aktif di company ini');
    }
    const usedInRab = await this.prisma.costWbsCost.findMany({
      where: { wbsItem: { projectId: id }, categoryId: { notIn: ids } },
      distinct: ['categoryId'],
      select: { category: { select: { name: true } } },
    });
    if (usedInRab.length > 0) {
      throw new Error(`Conflict: kategori ${usedInRab.map((row) => row.category.name).join(', ')} masih dipakai di RAB proyek`);
    }
    const usedInCostOut = await this.prisma.costOutItem.findMany({
      where: { costOut: { projectId: id }, categoryId: { notIn: ids } },
      distinct: ['categoryId'],
      select: { category: { select: { name: true } } },
    });
    if (usedInCostOut.length > 0) {
      throw new Error(`Conflict: kategori ${usedInCostOut.map((row) => row.category.name).join(', ')} masih dipakai di pengeluaran proyek`);
    }
    await this.prisma.$transaction([
      this.prisma.costProjectCategory.deleteMany({ where: { projectId: id, categoryId: { notIn: ids } } }),
      this.prisma.costProjectCategory.createMany({
        data: ids.map((categoryId) => ({ projectId: id, categoryId, selectedById: actor.userId })),
        skipDuplicates: true,
      }),
    ]);
    return this.detail(actor, id);
  }

  private accessWhere(actor: CostProjectActor): Prisma.CostProjectWhereInput {
    return actor.canManage
      ? { tenantId: actor.tenantId }
      : { tenantId: actor.tenantId, members: { some: { userId: actor.userId } } };
  }

  private assertManager(actor: CostProjectActor) {
    if (!actor.canManage) throw new Error('Unauthorized: tidak boleh mengelola proyek');
  }

  private async findOwned(tenantId: string, id: string) {
    const project = await this.prisma.costProject.findFirst({ where: { id, tenantId }, select: { id: true, startDate: true, endDate: true } });
    if (!project) throw new Error('Proyek not found');
    return project;
  }

  private assertDateRange(startDate: Date, endDate: Date) {
    if (endDate.getTime() < startDate.getTime()) throw new Error('Invalid date range: tanggal selesai harus setelah tanggal mulai');
  }

  /** Unik per company; kolasi database tidak membedakan huruf besar/kecil. */
  private async assertUniqueName(tenantId: string, name: string, exceptId?: string) {
    const existing = await this.prisma.costProject.findFirst({
      where: { tenantId, name, ...(exceptId ? { id: { not: exceptId } } : {}) },
      select: { id: true },
    });
    if (existing) throw new Error(`Conflict: Proyek "${name}" already exists`);
  }
}
