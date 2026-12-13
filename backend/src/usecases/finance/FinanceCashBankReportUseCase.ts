import { Prisma, type FinanceTransactionType, type PrismaClient } from '@prisma/client';

export type FinanceCashBankReportFilters = {
  from: Date;
  to: Date;
  accountId?: string | undefined;
  categoryId?: string | undefined;
  type?: FinanceTransactionType | undefined;
};

const ZERO = new Prisma.Decimal(0);
const money = (value: Prisma.Decimal) => value.toDecimalPlaces(2).toFixed(2);
const sumOf = (value: { _sum: { amount: Prisma.Decimal | null } } | undefined) => value?._sum.amount ?? ZERO;

type Movement = { totalIn: Prisma.Decimal; totalOut: Prisma.Decimal };

/**
 * Laporan Kas & Bank: ringkasan masuk/keluar, saldo per rekening, dan pengeluaran per kategori.
 * Hanya transaksi CONFIRMED yang dihitung. Saat semua rekening, transfer antar rekening netral (tidak masuk ringkasan).
 */
export class FinanceCashBankReportUseCase {
  constructor(private prisma: PrismaClient) {}

  async report(tenantId: string, filters: FinanceCashBankReportFilters) {
    await this.assertScope(tenantId, filters);
    const confirmed = { tenantId, status: 'CONFIRMED' as const };
    const period = { transactionDate: { gte: filters.from, lte: filters.to } };

    const accounts = await this.prisma.financeAccount.findMany({
      where: { tenantId, ...(filters.accountId ? { id: filters.accountId } : {}) },
      select: { id: true, code: true, name: true, isActive: true, openingBalance: true },
      orderBy: [{ code: 'asc' }],
    });
    const ids = accounts.map((account) => account.id);

    const [before, during, summaryOwn, summaryIncoming, categoryRows] = await Promise.all([
      this.movements({ ...confirmed, transactionDate: { lt: filters.from } }, ids),
      this.movements({ ...confirmed, ...period }, ids),
      this.prisma.financeTransaction.groupBy({
        by: ['type'],
        where: {
          ...confirmed,
          ...period,
          ...(filters.accountId ? { accountId: filters.accountId } : {}),
          ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
          ...(filters.type ? { type: filters.type } : {}),
        },
        _sum: { amount: true },
      }),
      filters.accountId && !filters.categoryId && (!filters.type || filters.type === 'TRANSFER')
        ? this.prisma.financeTransaction.aggregate({ where: { ...confirmed, ...period, type: 'TRANSFER', targetAccountId: filters.accountId }, _sum: { amount: true } })
        : Promise.resolve(undefined),
      this.prisma.financeTransaction.groupBy({
        by: ['categoryId'],
        where: {
          ...confirmed,
          ...period,
          type: 'EXPENSE',
          ...(filters.accountId ? { accountId: filters.accountId } : {}),
          ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
        },
        _sum: { amount: true },
        _count: { _all: true },
      }),
    ]);

    // Ringkasan: transfer hanya dihitung bila satu rekening dipilih (semua rekening → transfer netral).
    const byType = (type: FinanceTransactionType) => sumOf(summaryOwn.find((row) => row.type === type));
    const transferOut = filters.accountId ? byType('TRANSFER') : ZERO;
    const transferIn = sumOf(summaryIncoming);
    const totalIn = byType('INCOME').plus(transferIn);
    const totalOut = byType('EXPENSE').plus(transferOut);

    const totals = { openingBalance: ZERO, totalIn: ZERO, totalOut: ZERO, closingBalance: ZERO };
    const accountRows = accounts
      .map((account) => {
        const prior = before.get(account.id);
        const moved = during.get(account.id);
        const opening = account.openingBalance.plus(prior?.totalIn ?? ZERO).minus(prior?.totalOut ?? ZERO);
        const inflow = moved?.totalIn ?? ZERO;
        const outflow = moved?.totalOut ?? ZERO;
        return { account, opening, inflow, outflow, closing: opening.plus(inflow).minus(outflow) };
      })
      // Rekening nonaktif tanpa saldo dan tanpa mutasi tidak perlu tampil.
      .filter((row) => row.account.isActive || !row.opening.isZero() || !row.inflow.isZero() || !row.outflow.isZero());
    for (const row of accountRows) {
      totals.openingBalance = totals.openingBalance.plus(row.opening);
      totals.totalIn = totals.totalIn.plus(row.inflow);
      totals.totalOut = totals.totalOut.plus(row.outflow);
      totals.closingBalance = totals.closingBalance.plus(row.closing);
    }

    const categoryIds = categoryRows.map((row) => row.categoryId).filter((id): id is string => Boolean(id));
    const categories = categoryIds.length
      ? await this.prisma.financeExpenseCategory.findMany({ where: { tenantId, id: { in: categoryIds } }, select: { id: true, code: true, name: true } })
      : [];
    const categoryById = new Map(categories.map((category) => [category.id, category]));

    return {
      summary: { totalIn: money(totalIn), totalOut: money(totalOut), net: money(totalIn.minus(totalOut)) },
      accounts: accountRows.map(({ account, opening, inflow, outflow, closing }) => ({
        id: account.id,
        code: account.code,
        name: account.name,
        isActive: account.isActive,
        openingBalance: money(opening),
        totalIn: money(inflow),
        totalOut: money(outflow),
        closingBalance: money(closing),
      })),
      accountTotals: {
        openingBalance: money(totals.openingBalance),
        totalIn: money(totals.totalIn),
        totalOut: money(totals.totalOut),
        closingBalance: money(totals.closingBalance),
      },
      categories: categoryRows
        .map((row) => {
          const category = row.categoryId ? categoryById.get(row.categoryId) : undefined;
          return {
            id: category?.id ?? null,
            code: category?.code ?? null,
            name: category?.name ?? 'Tanpa Kategori',
            count: row._count._all,
            total: sumOf(row),
          };
        })
        .sort((a, b) => b.total.comparedTo(a.total))
        .map((row) => ({ ...row, total: money(row.total) })),
    };
  }

  /** Rekening/kategori pada filter harus milik company yang login. */
  private async assertScope(tenantId: string, filters: FinanceCashBankReportFilters) {
    const [account, category] = await Promise.all([
      filters.accountId ? this.prisma.financeAccount.findFirst({ where: { id: filters.accountId, tenantId }, select: { id: true } }) : Promise.resolve(true),
      filters.categoryId ? this.prisma.financeExpenseCategory.findFirst({ where: { id: filters.categoryId, tenantId }, select: { id: true } }) : Promise.resolve(true),
    ]);
    if (!account) throw new Error('Rekening not found');
    if (!category) throw new Error('Kategori not found');
  }

  /** Masuk/keluar per rekening (termasuk transfer) untuk rentang tanggal tertentu. */
  private async movements(where: Prisma.FinanceTransactionWhereInput, accountIds: string[]) {
    const result = new Map<string, Movement>();
    if (!accountIds.length) return result;
    const [own, incoming] = await Promise.all([
      this.prisma.financeTransaction.groupBy({ by: ['accountId', 'type'], where: { ...where, accountId: { in: accountIds } }, _sum: { amount: true } }),
      this.prisma.financeTransaction.groupBy({ by: ['targetAccountId'], where: { ...where, type: 'TRANSFER', targetAccountId: { in: accountIds } }, _sum: { amount: true } }),
    ]);
    const entry = (id: string) => {
      const existing = result.get(id);
      if (existing) return existing;
      const created = { totalIn: ZERO, totalOut: ZERO };
      result.set(id, created);
      return created;
    };
    for (const row of own) {
      const item = entry(row.accountId);
      if (row.type === 'INCOME') item.totalIn = item.totalIn.plus(sumOf(row));
      else item.totalOut = item.totalOut.plus(sumOf(row));
    }
    for (const row of incoming) {
      if (!row.targetAccountId) continue;
      const item = entry(row.targetAccountId);
      item.totalIn = item.totalIn.plus(sumOf(row));
    }
    return result;
  }
}
