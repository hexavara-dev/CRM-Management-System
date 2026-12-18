import type { Prisma, PrismaClient } from '@prisma/client';
import { ACTIVITY_COLORS } from './LeadActivityTypeUseCase.js';

/** Preset warna kategori arsip (sama dengan jenis aktivitas). */
export const ARCHIVE_CATEGORY_COLORS = ACTIVITY_COLORS;

/** Kode kategori sistem yang diisi otomatis oleh alur Lost Deal. */
export const DEAL_LOST_CODE = 'DEAL_LOST';

export type LeadArchiveCategoryInput = {
  name?: string;
  color?: string;
  isActive?: boolean;
};

export type LeadArchiveCategoryFilters = {
  search?: string;
  isActive?: boolean;
  page: number;
  limit: number;
};

type Db = PrismaClient | Prisma.TransactionClient;

/** Kategori arsip awal untuk company baru. */
export const DEFAULT_LEAD_ARCHIVE_CATEGORIES = [
  { code: 'NOT_RESPOND', name: 'Not Respond', color: 'red', isSystem: false },
  { code: 'INVALID', name: 'Invalid', color: 'yellow', isSystem: false },
  { code: 'NOT_QUALIFIED', name: 'Not Qualified', color: 'purple', isSystem: false },
  { code: DEAL_LOST_CODE, name: 'Deal Lost', color: 'gray', isSystem: true },
] as const;

export function defaultLeadArchiveCategories(tenantId: string): Prisma.LeadArchiveCategoryCreateManyInput[] {
  return DEFAULT_LEAD_ARCHIVE_CATEGORIES.map((category, index) => ({ ...category, tenantId, sortOrder: index }));
}

/** ID kategori sistem Deal Lost milik company; dibuat bila belum ada. */
export async function dealLostCategoryId(db: Db, tenantId: string) {
  const existing = await db.leadArchiveCategory.findFirst({ where: { tenantId, code: DEAL_LOST_CODE }, select: { id: true } });
  if (existing) return existing.id;
  const last = await db.leadArchiveCategory.aggregate({ where: { tenantId }, _max: { sortOrder: true } });
  const created = await db.leadArchiveCategory.create({
    data: { tenantId, code: DEAL_LOST_CODE, name: 'Deal Lost', color: 'gray', isSystem: true, sortOrder: (last._max.sortOrder ?? -1) + 1 },
    select: { id: true },
  });
  return created.id;
}

export const archiveCategorySelect = {
  id: true,
  code: true,
  name: true,
  color: true,
  isSystem: true,
  isActive: true,
  sortOrder: true,
} satisfies Prisma.LeadArchiveCategorySelect;

const select = {
  ...archiveCategorySelect,
  createdAt: true,
  updatedAt: true,
  _count: { select: { leads: true } },
} satisfies Prisma.LeadArchiveCategorySelect;

/**
 * Kategori arsip Lead yang dapat diatur company. Kategori sistem (Deal Lost) adalah mekanisme
 * Lost Deals: tidak tampil dan tidak dapat diubah di sini, dan selalu berada di urutan terakhir.
 */
export class LeadArchiveCategoryUseCase {
  constructor(private prisma: PrismaClient) {}

  async list(tenantId: string, filters: LeadArchiveCategoryFilters) {
    const where: Prisma.LeadArchiveCategoryWhereInput = { tenantId, isSystem: false };
    if (filters.search) where.name = { contains: filters.search };
    if (filters.isActive !== undefined) where.isActive = filters.isActive;
    const [rows, total] = await Promise.all([
      this.prisma.leadArchiveCategory.findMany({
        where,
        select,
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit,
      }),
      this.prisma.leadArchiveCategory.count({ where }),
    ]);
    return {
      data: rows.map(({ _count, ...row }) => ({ ...row, leadCount: _count.leads })),
      meta: { total, page: filters.page, limit: filters.limit, totalPages: Math.ceil(total / filters.limit) },
    };
  }

  private async find(id: string, tenantId: string) {
    const category = await this.prisma.leadArchiveCategory.findFirst({
      where: { id, tenantId, isSystem: false },
      select: { id: true, isSystem: true, _count: { select: { leads: true } } },
    });
    if (!category) throw new Error('Lead archive category not found');
    return category;
  }

  /** Nama unik per company; kolasi database tidak membedakan huruf besar/kecil. */
  private async assertUniqueName(tenantId: string, name: string, exceptId?: string) {
    const existing = await this.prisma.leadArchiveCategory.findFirst({
      where: { tenantId, name, ...(exceptId ? { id: { not: exceptId } } : {}) },
      select: { id: true },
    });
    if (existing) throw new Error(`Lead archive category "${name}" already exists`);
  }

  async create(tenantId: string, input: LeadArchiveCategoryInput) {
    const name = input.name as string;
    await this.assertUniqueName(tenantId, name);
    const last = await this.prisma.leadArchiveCategory.aggregate({ where: { tenantId, isSystem: false }, _max: { sortOrder: true } });
    const { _count, ...row } = await this.prisma.leadArchiveCategory.create({
      data: {
        tenantId,
        name,
        color: input.color as string,
        isActive: input.isActive ?? true,
        sortOrder: (last._max.sortOrder ?? -1) + 1,
      },
      select,
    });
    return { ...row, leadCount: _count.leads };
  }

  async update(id: string, tenantId: string, input: LeadArchiveCategoryInput) {
    await this.find(id, tenantId);
    if (input.name !== undefined) await this.assertUniqueName(tenantId, input.name, id);
    const data: Prisma.LeadArchiveCategoryUpdateInput = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.color !== undefined) data.color = input.color;
    if (input.isActive !== undefined) data.isActive = input.isActive;
    const { _count, ...row } = await this.prisma.leadArchiveCategory.update({ where: { id }, data, select });
    return { ...row, leadCount: _count.leads };
  }

  /** Menyimpan urutan baru; `ids` harus berisi seluruh kategori non-sistem milik company. */
  async reorder(tenantId: string, ids: string[]) {
    const rows = await this.prisma.leadArchiveCategory.findMany({ where: { tenantId }, select: { id: true, isSystem: true } });
    const owned = new Set(rows.filter((row) => !row.isSystem).map((row) => row.id));
    if (ids.length !== owned.size || !ids.every((id) => owned.has(id))) {
      throw new Error('ids must contain every archive category of the company');
    }
    const system = rows.filter((row) => row.isSystem).map((row) => row.id);
    await this.prisma.$transaction(
      [...ids, ...system].map((id, index) => this.prisma.leadArchiveCategory.update({ where: { id }, data: { sortOrder: index } }))
    );
    return this.list(tenantId, { page: 1, limit: 100 });
  }

  /** Hapus permanen hanya untuk kategori yang belum dipakai Lead; selain itu cukup dinonaktifkan. */
  async remove(id: string, tenantId: string) {
    const category = await this.find(id, tenantId);
    if (category._count.leads > 0) throw new Error('Archive category is used by archived Leads (conflict); deactivate it instead');
    await this.prisma.leadArchiveCategory.delete({ where: { id } });
  }
}
