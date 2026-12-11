import type { Prisma, PrismaClient } from '@prisma/client';

export type FinanceExpenseCategoryInput = { code?: string; name?: string; description?: string | null; isActive?: boolean };
export type FinanceExpenseCategoryFilters = { page: number; limit: number; search?: string | undefined; isActive?: boolean | undefined };

const SELECT = { id: true, code: true, name: true, description: true, isActive: true, createdAt: true, updatedAt: true } satisfies Prisma.FinanceExpenseCategorySelect;

/** Master kategori pengeluaran per company (modul Finance). Semua query dibatasi tenantId. */
export class FinanceExpenseCategoryUseCase {
  constructor(private prisma: PrismaClient) {}

  async list(tenantId: string, filters: FinanceExpenseCategoryFilters) {
    const search = filters.search?.trim();
    const where: Prisma.FinanceExpenseCategoryWhereInput = {
      tenantId,
      ...(filters.isActive !== undefined ? { isActive: filters.isActive } : {}),
      ...(search ? { OR: [{ code: { contains: search } }, { name: { contains: search } }, { description: { contains: search } }] } : {}),
    };
    const [data, total] = await Promise.all([
      this.prisma.financeExpenseCategory.findMany({
        where,
        select: SELECT,
        orderBy: [{ code: 'asc' }, { id: 'asc' }],
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit,
      }),
      this.prisma.financeExpenseCategory.count({ where }),
    ]);
    return { data, meta: { total, page: filters.page, limit: filters.limit, totalPages: Math.max(1, Math.ceil(total / filters.limit)) } };
  }

  async create(tenantId: string, input: FinanceExpenseCategoryInput) {
    await this.assertUniqueCode(tenantId, input.code!);
    return this.prisma.financeExpenseCategory.create({
      data: { tenantId, code: input.code!, name: input.name!, description: input.description ?? null, isActive: input.isActive ?? true },
      select: SELECT,
    });
  }

  async update(tenantId: string, id: string, input: FinanceExpenseCategoryInput) {
    await this.findOwned(tenantId, id);
    if (input.code !== undefined) await this.assertUniqueCode(tenantId, input.code, id);
    return this.prisma.financeExpenseCategory.update({ where: { id }, data: input, select: SELECT });
  }

  /** Kategori yang sudah dipakai transaksi tidak bisa dihapus; cukup dinonaktifkan. */
  async remove(tenantId: string, id: string) {
    await this.findOwned(tenantId, id);
    const used = await this.prisma.financeTransaction.count({ where: { categoryId: id } });
    if (used > 0) throw new Error(`Conflict: Kategori dipakai ${used} transaksi, nonaktifkan saja`);
    await this.prisma.financeExpenseCategory.delete({ where: { id } });
    return { message: 'Kategori pengeluaran deleted' };
  }

  private async findOwned(tenantId: string, id: string) {
    const row = await this.prisma.financeExpenseCategory.findFirst({ where: { id, tenantId }, select: { id: true } });
    if (!row) throw new Error('Kategori pengeluaran not found');
  }

  private async assertUniqueCode(tenantId: string, code: string, exceptId?: string) {
    const existing = await this.prisma.financeExpenseCategory.findFirst({
      where: { tenantId, code, ...(exceptId ? { id: { not: exceptId } } : {}) },
      select: { id: true },
    });
    if (existing) throw new Error(`Conflict: Kode kategori "${code}" sudah dipakai`);
  }
}
