import type { CostCategoryType, PrismaClient } from '@prisma/client';

/** Jenis master data Cost Management (penggabungan CBS). */
export const COST_MASTER_KINDS = ['categories', 'vendors', 'item-descriptions'] as const;
export type CostMasterKind = (typeof COST_MASTER_KINDS)[number];

export type CostCategoryInput = { name?: string; costType?: CostCategoryType; description?: string | null; isActive?: boolean };
export type CostVendorInput = {
  name?: string;
  contactPerson?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  isActive?: boolean;
};
export type CostItemDescriptionInput = { description?: string; isActive?: boolean };
export type CostMasterInput = CostCategoryInput | CostVendorInput | CostItemDescriptionInput;

export type CostMasterFilters = {
  page: number;
  limit: number;
  search?: string | undefined;
  isActive?: boolean | undefined;
  costType?: CostCategoryType | undefined;
};

/** Bagian delegate Prisma yang dipakai; ketiga model punya bentuk query yang sama. */
type Delegate = {
  findMany(args: object): Promise<unknown[]>;
  count(args: object): Promise<number>;
  findFirst(args: object): Promise<{ id: string } | null>;
  create(args: object): Promise<unknown>;
  update(args: object): Promise<unknown>;
  delete(args: object): Promise<unknown>;
};

type KindConfig = {
  delegate: (prisma: PrismaClient) => Delegate;
  /** Kolom yang unik per company dan dipakai untuk urutan. */
  uniqueField: 'name' | 'description';
  searchFields: readonly string[];
  label: string;
};

const CONFIG: Record<CostMasterKind, KindConfig> = {
  categories: {
    delegate: (prisma) => prisma.costCategory as unknown as Delegate,
    uniqueField: 'name',
    searchFields: ['name', 'description'],
    label: 'Kategori CBS',
  },
  vendors: {
    delegate: (prisma) => prisma.costVendor as unknown as Delegate,
    uniqueField: 'name',
    searchFields: ['name', 'contactPerson', 'phone', 'email'],
    label: 'Vendor',
  },
  'item-descriptions': {
    delegate: (prisma) => prisma.costItemDescription as unknown as Delegate,
    uniqueField: 'description',
    searchFields: ['description'],
    label: 'Deskripsi item biaya',
  },
};

/**
 * Master data Cost Management per company: kategori CBS, vendor, dan deskripsi item biaya.
 * Semua query dibatasi tenantId; data company lain dianggap tidak ada (404).
 */
export class CostMasterUseCase {
  constructor(private prisma: PrismaClient) {}

  async list(kind: CostMasterKind, tenantId: string, filters: CostMasterFilters) {
    const { delegate, uniqueField, searchFields } = this.config(kind);
    const search = filters.search?.trim();
    const where = {
      tenantId,
      ...(filters.isActive !== undefined ? { isActive: filters.isActive } : {}),
      ...(kind === 'categories' && filters.costType ? { costType: filters.costType } : {}),
      ...(search ? { OR: searchFields.map((field) => ({ [field]: { contains: search } })) } : {}),
    };
    const [data, total] = await Promise.all([
      delegate.findMany({
        where,
        orderBy: [{ [uniqueField]: 'asc' }, { id: 'asc' }],
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit,
      }),
      delegate.count({ where }),
    ]);
    return { data, meta: { total, page: filters.page, limit: filters.limit, totalPages: Math.max(1, Math.ceil(total / filters.limit)) } };
  }

  async create(kind: CostMasterKind, tenantId: string, input: CostMasterInput, actorId?: string) {
    const { delegate, uniqueField } = this.config(kind);
    await this.assertUnique(kind, tenantId, (input as Record<string, unknown>)[uniqueField] as string);
    return delegate.create({
      data: { ...input, tenantId, ...(kind === 'categories' && actorId ? { createdById: actorId } : {}) },
    });
  }

  async update(kind: CostMasterKind, id: string, tenantId: string, input: CostMasterInput) {
    const { delegate, uniqueField } = this.config(kind);
    await this.assertExists(kind, id, tenantId);
    const unique = (input as Record<string, unknown>)[uniqueField];
    if (typeof unique === 'string') await this.assertUnique(kind, tenantId, unique, id);
    return delegate.update({ where: { id }, data: input });
  }

  /** Kategori yang dipakai proyek tidak bisa dihapus; cukup dinonaktifkan. */
  async remove(kind: CostMasterKind, id: string, tenantId: string) {
    await this.assertExists(kind, id, tenantId);
    if (kind === 'categories') {
      const used = await this.prisma.costProjectCategory.count({ where: { categoryId: id } });
      if (used > 0) throw new Error(`Conflict: Kategori CBS masih dipakai ${used} proyek, nonaktifkan saja`);
      const spent = await this.prisma.costOutItem.count({ where: { categoryId: id } });
      if (spent > 0) throw new Error(`Conflict: Kategori CBS dipakai ${spent} item pengeluaran, nonaktifkan saja`);
    }
    if (kind === 'vendors') {
      const used = await this.prisma.costOut.count({ where: { vendorId: id } });
      if (used > 0) throw new Error(`Conflict: Vendor dipakai ${used} pengeluaran, nonaktifkan saja`);
    }
    await this.config(kind).delegate.delete({ where: { id } });
    return { message: `${this.config(kind).label} deleted` };
  }

  private config(kind: CostMasterKind) {
    const config = CONFIG[kind];
    return { ...config, delegate: config.delegate(this.prisma) };
  }

  private async assertExists(kind: CostMasterKind, id: string, tenantId: string) {
    const row = await this.config(kind).delegate.findFirst({ where: { id, tenantId }, select: { id: true } });
    if (!row) throw new Error(`${this.config(kind).label} not found`);
  }

  /** Unik per company; kolasi database tidak membedakan huruf besar/kecil. */
  private async assertUnique(kind: CostMasterKind, tenantId: string, value: string, exceptId?: string) {
    const { delegate, uniqueField, label } = this.config(kind);
    const existing = await delegate.findFirst({
      where: { tenantId, [uniqueField]: value, ...(exceptId ? { id: { not: exceptId } } : {}) },
      select: { id: true },
    });
    if (existing) throw new Error(`Conflict: ${label} "${value}" already exists`);
  }
}
