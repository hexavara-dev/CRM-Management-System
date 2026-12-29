import type { CostBudgetType, CostProjectStatus, Prisma, PrismaClient } from '@prisma/client';
import { localStorage } from '../../infrastructure/storage/localStorage.js';
import { COST_ONLY_ROLES } from '../auth/defaultRolePermissions.js';
import { dateOnly, weekStartOf } from './costSchedule.js';

export type CostProjectInput = {
  name?: string;
  description?: string | null;
  location?: string | null;
  budget?: number;
  startDate?: Date;
  endDate?: Date;
  status?: CostProjectStatus;
  isTerminByProgress?: boolean;
  /** RAP (default) atau RAB; RAB wajib margin. */
  budgetType?: CostBudgetType;
  /** Margin RAB dalam persen (0–99,99). Pada RAP selalu 0. */
  marginPercent?: number;
};

export type CostProjectImage = { originalname: string; mimetype: string; buffer: Buffer };

/** Termin awal yang diisi di wizard tambah proyek; nomor termin mengikuti urutan. */
export type CostProjectTerminDraft = { description: string | null; nominal: number; progressPercent: number | null };

/** Data tambahan wizard tambah proyek; termin butuh izin cost.planning.manage. */
export type CostProjectSetup = { termins: CostProjectTerminDraft[]; categoryIds: string[]; canPlan: boolean };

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
  constructor(private prisma: PrismaClient, private storage: typeof localStorage = localStorage) {}

  async list(actor: CostProjectActor, filters: CostProjectFilters) {
    const access = this.accessWhere(actor);
    const search = filters.search?.trim();
    const where: Prisma.CostProjectWhereInput = {
      ...access,
      ...(filters.status ? { status: filters.status } : {}),
      ...(search ? { OR: [{ name: { contains: search } }, { location: { contains: search } }] } : {}),
    };
    const [data, total, groups, costOutGroups] = await Promise.all([
      this.prisma.costProject.findMany({
        where,
        orderBy: [{ startDate: 'desc' }, { name: 'asc' }, { id: 'asc' }],
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit,
        include: { _count: { select: { members: true, categories: true } } },
      }),
      this.prisma.costProject.count({ where }),
      this.prisma.costProject.groupBy({ by: ['status'], where: access, _count: { _all: true }, _sum: { budget: true } }),
      // Realisasi = pengeluaran disetujui; request = pengeluaran yang masih menunggu/diproses.
      this.prisma.costOut.groupBy({ by: ['status'], where: { project: access }, _sum: { totalAmount: true } }),
    ]);
    let totalRealization = 0;
    let totalRequest = 0;
    for (const group of costOutGroups) {
      const amount = Number(group._sum.totalAmount ?? 0);
      if (group.status === 'APPROVED') totalRealization += amount;
      else if (group.status === 'PENDING' || group.status === 'IN_REVIEW') totalRequest += amount;
    }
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
      summary: { totalProjects, totalBudget, totalRealization, totalRequest, byStatus },
    };
  }

  async detail(actor: CostProjectActor, id: string) {
    const project = await this.prisma.costProject.findFirst({ where: { id, ...this.accessWhere(actor) }, include: DETAIL_INCLUDE });
    if (!project) throw new Error('Proyek not found');
    return project;
  }

  /**
   * Proyek baru beserta termin awal, kategori CBS, dan foto (wizard tambah proyek).
   * Semua data disimpan dalam satu transaksi; foto yang sudah diunggah dihapus lagi bila gagal.
   */
  async create(
    actor: CostProjectActor,
    input: CostProjectInput,
    setup: CostProjectSetup = { termins: [], categoryIds: [], canPlan: false },
    image?: CostProjectImage
  ) {
    this.assertManager(actor);
    const { name, startDate, endDate } = input;
    if (!name || !startDate || !endDate) throw new Error('Invalid project: nama, tanggal mulai, dan tanggal selesai wajib diisi');
    this.assertDateRange(startDate, endDate);
    await this.assertUniqueName(actor.tenantId, name);
    if (setup.termins.length > 0 && !setup.canPlan) throw new Error('Unauthorized: tidak boleh mengelola termin');
    this.assertTermins(Boolean(input.isTerminByProgress), setup.termins);
    input = { ...input, ...this.budgetSetting(input.budgetType ?? 'RAP', input.marginPercent) };
    const categoryIds = [...new Set(setup.categoryIds)];
    if (categoryIds.length > 0) {
      const valid = await this.prisma.costCategory.count({ where: { id: { in: categoryIds }, tenantId: actor.tenantId, isActive: true } });
      if (valid !== categoryIds.length) throw new Error('Invalid categories: pilih kategori CBS aktif di company ini');
    }

    const imagePath = image ? await this.storeImage(actor.tenantId, image) : null;
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const project = await tx.costProject.create({
          data: {
            ...input,
            name,
            startDate,
            endDate,
            imageUrl: imagePath ? this.storage.getPublicUrl(imagePath).publicUrl : null,
            tenantId: actor.tenantId,
            createdById: actor.userId,
          },
        });
        if (setup.termins.length > 0) {
          await tx.costTermin.createMany({
            data: setup.termins.map((termin, index) => ({
              projectId: project.id,
              category: 'TERMIN' as const,
              sequence: index + 1,
              description: termin.description,
              nominal: termin.nominal,
              progressPercent: input.isTerminByProgress ? termin.progressPercent : null,
              createdById: actor.userId,
            })),
          });
        }
        if (categoryIds.length > 0) {
          await tx.costProjectCategory.createMany({
            data: categoryIds.map((categoryId) => ({ projectId: project.id, categoryId, selectedById: actor.userId })),
          });
        }
        return project;
      });
      return this.detail(actor, created.id);
    } catch (error) {
      if (imagePath) await this.storage.remove([imagePath]);
      throw error;
    }
  }

  /** `image` mengganti foto; `removeImage` menghapus foto (kembali ke gambar default). */
  async update(actor: CostProjectActor, id: string, input: CostProjectInput, image?: CostProjectImage, removeImage = false) {
    this.assertManager(actor);
    const existing = await this.findOwned(actor.tenantId, id);
    this.assertDateRange(input.startDate ?? existing.startDate, input.endDate ?? existing.endDate);
    await this.assertScheduleInside(id, existing, input);
    if (input.name !== undefined) await this.assertUniqueName(actor.tenantId, input.name, id);
    if (input.budgetType !== undefined || input.marginPercent !== undefined) {
      const budgetType = input.budgetType ?? existing.budgetType;
      if (budgetType !== existing.budgetType) {
        const priced = await this.prisma.costWbsCost.count({ where: { wbsItem: { projectId: id } } });
        if (priced > 0) throw new Error('Conflict: jenis anggaran tidak bisa diubah karena WBS sudah memiliki harga');
      }
      const margin = input.marginPercent ?? (budgetType === existing.budgetType ? Number(existing.marginPercent) : undefined);
      input = { ...input, ...this.budgetSetting(budgetType, margin) };
    }
    const imagePath = image ? await this.storeImage(actor.tenantId, image) : null;
    const data: Prisma.CostProjectUpdateInput = { ...input };
    if (imagePath) data.imageUrl = this.storage.getPublicUrl(imagePath).publicUrl;
    else if (removeImage) data.imageUrl = null;
    try {
      await this.prisma.costProject.update({ where: { id }, data });
    } catch (error) {
      if (imagePath) await this.storage.remove([imagePath]);
      throw error;
    }
    if ((imagePath || removeImage) && existing.imageUrl) {
      const oldPath = this.storagePath(existing.imageUrl);
      if (oldPath) await this.storage.remove([oldPath]);
    }
    return this.detail(actor, id);
  }

  /** Tanggal proyek tidak boleh dipersempit sampai memotong minggu atau bulan yang sudah dijadwalkan. */
  private async assertScheduleInside(projectId: string, existing: { startDate: Date; endDate: Date }, input: CostProjectInput) {
    const start = input.startDate ?? existing.startDate;
    const end = input.endDate ?? existing.endDate;
    if (start <= existing.startDate && end >= existing.endDate) return;
    const [weeks, months] = await Promise.all([
      this.prisma.costScheduleWeek.findMany({
        where: {
          wbsItem: { projectId },
          OR: [{ weekStart: { lt: new Date(`${weekStartOf(dateOnly(start))}T00:00:00Z`) } }, { weekStart: { gt: end } }],
        },
        distinct: ['wbsItemId'],
        select: { wbsItemId: true },
      }),
      this.prisma.costScheduleMonth.findMany({
        where: {
          wbsItem: { projectId },
          OR: [{ month: { lt: new Date(`${dateOnly(start).slice(0, 7)}-01T00:00:00Z`) } }, { month: { gt: end } }],
        },
        distinct: ['wbsItemId'],
        select: { wbsItemId: true },
      }),
    ]);
    const outside = new Set([...weeks, ...months].map((row) => row.wbsItemId));
    if (outside.size > 0) {
      throw new Error(`Conflict: ${outside.size} pekerjaan sudah dijadwalkan di luar tanggal baru, sesuaikan Schedule Timeline terlebih dahulu`);
    }
  }

  /** RAB wajib margin 0–99,99%; RAP selalu margin 0. */
  private budgetSetting(budgetType: CostBudgetType, marginPercent: number | undefined) {
    if (budgetType === 'RAP') return { budgetType, marginPercent: 0 };
    if (marginPercent === undefined) throw new Error('Invalid marginPercent: margin wajib diisi untuk anggaran RAB');
    return { budgetType, marginPercent };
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
    const project = await this.prisma.costProject.findFirst({
      where: { id, tenantId },
      select: { id: true, startDate: true, endDate: true, imageUrl: true, budgetType: true, marginPercent: true },
    });
    if (!project) throw new Error('Proyek not found');
    return project;
  }

  /** Nominal termin awal wajib > 0; persentase progress wajib dan naik bila proyek berbasis progress. */
  private assertTermins(byProgress: boolean, termins: CostProjectTerminDraft[]) {
    let previous = -1;
    for (const [index, termin] of termins.entries()) {
      const label = `Termin ${index + 1}`;
      if (!(termin.nominal > 0)) throw new Error(`Invalid termins: nominal ${label} harus lebih dari 0`);
      if (!byProgress) {
        if (termin.progressPercent !== null) throw new Error('Invalid termins: persentase hanya untuk proyek berbasis progress');
        continue;
      }
      const percent = termin.progressPercent;
      if (percent === null) throw new Error(`Invalid termins: persentase progress ${label} wajib diisi`);
      if (percent <= previous) throw new Error(`Invalid termins: persentase ${label} harus lebih besar dari termin sebelumnya`);
      previous = percent;
    }
  }

  private async storeImage(tenantId: string, image: CostProjectImage) {
    const safeName = image.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    const filePath = `${tenantId}/cost/projects/${Date.now()}_${safeName}`;
    await this.storage.upload(filePath, image.buffer);
    return filePath;
  }

  /** Path file di storage dari URL publik `/uploads/...`. */
  private storagePath(url: string) {
    const marker = '/uploads/';
    const index = url.indexOf(marker);
    return index === -1 ? null : url.slice(index + marker.length);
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
