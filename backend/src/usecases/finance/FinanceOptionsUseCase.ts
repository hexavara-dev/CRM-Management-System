import type { PrismaClient } from '@prisma/client';

/**
 * Pilihan rekening dan kategori pengeluaran aktif untuk modul lain (Cost In, approve Cost Out).
 * Hanya identitas tanpa saldo, agar user tanpa izin Finance tetap bisa memilih rekening.
 */
export class FinanceOptionsUseCase {
  constructor(private prisma: PrismaClient) {}

  async options(tenantId: string) {
    const [accounts, expenseCategories] = await Promise.all([
      this.prisma.financeAccount.findMany({
        where: { tenantId, isActive: true },
        orderBy: [{ code: 'asc' }],
        select: { id: true, code: true, name: true, type: true, projectId: true },
      }),
      this.prisma.financeExpenseCategory.findMany({
        where: { tenantId, isActive: true },
        orderBy: [{ code: 'asc' }],
        select: { id: true, code: true, name: true },
      }),
    ]);
    return { accounts, expenseCategories };
  }
}
