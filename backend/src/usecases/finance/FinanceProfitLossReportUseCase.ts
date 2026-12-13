import { Prisma, type PrismaClient } from '@prisma/client';

export type FinanceProfitLossFilters = {
  from: Date;
  to: Date;
  salesId?: string | undefined;
  customerId?: string | undefined;
  accountId?: string | undefined;
};

const ZERO = new Prisma.Decimal(0);
const DAY_MS = 86_400_000;
/** Selisih Asia/Jakarta (UTC+7) untuk batas hari pada kolom DateTime (paidAt). */
const JAKARTA_OFFSET_MS = 7 * 60 * 60 * 1000;
const money = (value: Prisma.Decimal) => value.toDecimalPlaces(2).toFixed(2);

/** Persentase satu angka desimal; 0 bila pembagi 0. */
const percentOf = (value: Prisma.Decimal, base: Prisma.Decimal) => (base.isZero() ? 0 : value.div(base).times(100).toDecimalPlaces(1).toNumber());

/**
 * Laporan Laba Rugi (basis kas):
 * - Pemasukan = pembayaran deal PAID dalam periode + transaksi Finance INCOME CONFIRMED.
 * - Pengeluaran = transaksi Finance EXPENSE CONFIRMED per kategori.
 * - Total Penjualan (Sales Order) = nilai Deal Won yang closing dalam periode, sebagai pembagi "% dari Penjualan".
 * Filter Sales/Customer hanya berlaku untuk data deal; filter Rekening hanya untuk transaksi Finance.
 */
export class FinanceProfitLossReportUseCase {
  constructor(private prisma: PrismaClient) {}

  async report(tenantId: string, filters: FinanceProfitLossFilters) {
    await this.assertScope(tenantId, filters);
    const dealScope: Prisma.LeadWhereInput = {
      tenantId,
      isDeal: true,
      ...(filters.salesId ? { assignedUserId: filters.salesId } : {}),
      ...(filters.customerId ? { customerId: filters.customerId } : {}),
    };
    const finance = {
      tenantId,
      status: 'CONFIRMED' as const,
      transactionDate: { gte: filters.from, lte: filters.to },
      ...(filters.accountId ? { accountId: filters.accountId } : {}),
    };
    const paidFrom = new Date(filters.from.getTime() - JAKARTA_OFFSET_MS);
    const paidUntil = new Date(filters.to.getTime() + DAY_MS - JAKARTA_OFFSET_MS);

    const wonStage = await this.prisma.stage.findFirst({ where: { tenantId, entityType: 'deal', isWonStage: true }, select: { id: true } });
    const [payments, otherIncome, expenses, salesOrders, options] = await Promise.all([
      this.prisma.dealPayment.aggregate({
        where: { tenantId, status: 'PAID', paidAt: { gte: paidFrom, lt: paidUntil }, deal: dealScope },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      this.prisma.financeTransaction.aggregate({ where: { ...finance, type: 'INCOME' }, _sum: { amount: true }, _count: { _all: true } }),
      this.prisma.financeTransaction.groupBy({ by: ['categoryId'], where: { ...finance, type: 'EXPENSE' }, _sum: { amount: true }, _count: { _all: true } }),
      wonStage
        ? this.prisma.lead.aggregate({
            where: { ...dealScope, stageId: wonStage.id, closingDate: { gte: filters.from, lte: filters.to } },
            _sum: { amount: true },
            _count: { _all: true },
          })
        : Promise.resolve(null),
      this.options(tenantId),
    ]);

    const categoryIds = expenses.map((row) => row.categoryId).filter((id): id is string => Boolean(id));
    const categories = categoryIds.length
      ? await this.prisma.financeExpenseCategory.findMany({ where: { tenantId, id: { in: categoryIds } }, select: { id: true, code: true, name: true } })
      : [];
    const categoryById = new Map(categories.map((category) => [category.id, category]));

    const paymentTotal = new Prisma.Decimal((payments._sum.amount ?? 0n).toString());
    const otherIncomeTotal = otherIncome._sum.amount ?? ZERO;
    const incomeTotal = paymentTotal.plus(otherIncomeTotal);
    const expenseRows = expenses
      .map((row) => {
        const category = row.categoryId ? categoryById.get(row.categoryId) : undefined;
        return { categoryId: category?.id ?? null, code: category?.code ?? null, name: category?.name ?? 'Tanpa Kategori', total: row._sum.amount ?? ZERO, count: row._count._all };
      })
      .sort((a, b) => b.total.comparedTo(a.total));
    const expenseTotal = expenseRows.reduce((sum, row) => sum.plus(row.total), ZERO);
    const expenseCount = expenseRows.reduce((sum, row) => sum + row.count, 0);
    const salesTotal = salesOrders?._sum.amount ?? ZERO;
    const net = incomeTotal.minus(expenseTotal);

    return {
      summary: {
        income: { total: money(incomeTotal), count: payments._count._all + otherIncome._count._all },
        expense: { total: money(expenseTotal), count: expenseCount },
        net: money(net),
        margin: percentOf(net, incomeTotal),
        salesOrder: { total: money(salesTotal), count: salesOrders?._count._all ?? 0 },
        incomePercent: percentOf(incomeTotal, salesTotal),
        expensePercent: percentOf(expenseTotal, salesTotal),
        netPercent: percentOf(net, salesTotal),
      },
      income: [
        { key: 'deal-payments', name: 'Penjualan (Pembayaran Deal)', total: money(paymentTotal), count: payments._count._all, percent: percentOf(paymentTotal, salesTotal) },
        { key: 'other-income', name: 'Pemasukan Lain', total: money(otherIncomeTotal), count: otherIncome._count._all, percent: percentOf(otherIncomeTotal, salesTotal) },
      ],
      expense: expenseRows.map((row) => ({ ...row, total: money(row.total), percent: percentOf(row.total, salesTotal) })),
      options,
    };
  }

  /** Pilihan filter: sales & customer yang punya deal di company ini. */
  private async options(tenantId: string) {
    const [sales, customers] = await Promise.all([
      this.prisma.user.findMany({
        where: { tenantId, assignedLeads: { some: { tenantId, isDeal: true } } },
        select: { id: true, name: true, email: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.customer.findMany({
        where: { tenantId, leads: { some: { tenantId, isDeal: true } } },
        select: { id: true, firstName: true, lastName: true },
        orderBy: { firstName: 'asc' },
      }),
    ]);
    return {
      sales: sales.map((user) => ({ id: user.id, name: user.name || user.email })),
      customers: customers.map((customer) => ({ id: customer.id, name: [customer.firstName, customer.lastName].filter(Boolean).join(' ') })),
    };
  }

  /** Sales, customer, dan rekening pada filter harus milik company yang login. */
  private async assertScope(tenantId: string, filters: FinanceProfitLossFilters) {
    const [sales, customer, account] = await Promise.all([
      filters.salesId ? this.prisma.user.findFirst({ where: { id: filters.salesId, tenantId }, select: { id: true } }) : Promise.resolve(true),
      filters.customerId ? this.prisma.customer.findFirst({ where: { id: filters.customerId, tenantId }, select: { id: true } }) : Promise.resolve(true),
      filters.accountId ? this.prisma.financeAccount.findFirst({ where: { id: filters.accountId, tenantId }, select: { id: true } }) : Promise.resolve(true),
    ]);
    if (!sales) throw new Error('Sales not found');
    if (!customer) throw new Error('Customer not found');
    if (!account) throw new Error('Rekening not found');
  }
}
