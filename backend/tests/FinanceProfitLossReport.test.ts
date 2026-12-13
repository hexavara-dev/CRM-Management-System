import { jest } from '@jest/globals';
import { Prisma } from '@prisma/client';
import { FinanceProfitLossReportUseCase, type FinanceProfitLossFilters } from '../src/usecases/finance/FinanceProfitLossReportUseCase.js';
import { validateFinanceProfitLossQuery } from '../src/presentation/validation/financeProfitLoss.js';

type Mock = jest.Mock<(...args: any[]) => any>;
const fn = (value?: unknown): Mock => jest.fn<(...args: any[]) => any>().mockResolvedValue(value);
const D = (value: string) => new Prisma.Decimal(value);

const filters = (over: Partial<FinanceProfitLossFilters> = {}): FinanceProfitLossFilters => ({
  from: new Date('2026-12-01T00:00:00Z'),
  to: new Date('2026-12-31T00:00:00Z'),
  ...over,
});

function setup(over: { wonStage?: unknown; sales?: unknown; payments?: bigint | null; salesTotal?: string | null } = {}) {
  const prisma: any = {
    stage: { findFirst: fn(over.wonStage === undefined ? { id: 'won' } : over.wonStage) },
    dealPayment: { aggregate: fn({ _sum: { amount: over.payments === undefined ? 600n : over.payments }, _count: { _all: 2 } }) },
    financeTransaction: {
      aggregate: fn({ _sum: { amount: D('400') }, _count: { _all: 1 } }),
      groupBy: fn([
        { categoryId: null, _sum: { amount: D('50') }, _count: { _all: 1 } },
        { categoryId: 'c-1', _sum: { amount: D('250') }, _count: { _all: 3 } },
      ]),
    },
    lead: { aggregate: fn({ _sum: { amount: over.salesTotal === undefined ? D('2000') : over.salesTotal === null ? null : D(over.salesTotal) }, _count: { _all: 1 } }) },
    financeExpenseCategory: { findMany: fn([{ id: 'c-1', code: 'HPP', name: 'Pembelian Barang (HPP)' }]) },
    user: { findMany: fn([{ id: 'u-1', name: null, email: 's@x.id' }]), findFirst: fn(over.sales === undefined ? { id: 'u-1' } : over.sales) },
    customer: { findMany: fn([{ id: 'cu-1', firstName: 'Budi', lastName: 'S' }]), findFirst: fn({ id: 'cu-1' }) },
    financeAccount: { findFirst: fn({ id: 'a-1' }) },
  };
  return { prisma, useCase: new FinanceProfitLossReportUseCase(prisma) };
}

describe('FinanceProfitLossReportUseCase', () => {
  it('pemasukan = pembayaran deal + INCOME; pengeluaran per kategori; persentase dari penjualan', async () => {
    const { useCase } = setup();
    const result = await useCase.report('t-1', filters());
    expect(result.summary).toEqual({
      income: { total: '1000.00', count: 3 },
      expense: { total: '300.00', count: 4 },
      net: '700.00',
      margin: 70,
      salesOrder: { total: '2000.00', count: 1 },
      incomePercent: 50,
      expensePercent: 15,
      netPercent: 35,
    });
    expect(result.income.map((row) => [row.key, row.total, row.percent])).toEqual([
      ['deal-payments', '600.00', 30],
      ['other-income', '400.00', 20],
    ]);
    expect(result.expense.map((row) => [row.name, row.total, row.count])).toEqual([
      ['Pembelian Barang (HPP)', '250.00', 3],
      ['Tanpa Kategori', '50.00', 1],
    ]);
    expect(result.options).toEqual({ sales: [{ id: 'u-1', name: 's@x.id' }], customers: [{ id: 'cu-1', name: 'Budi S' }] });
  });

  it('filter sales/customer ke deal, rekening ke transaksi; batas paidAt zona Jakarta', async () => {
    const { prisma, useCase } = setup();
    await useCase.report('t-1', filters({ salesId: 'u-1', customerId: 'cu-1', accountId: 'a-1' }));
    const paymentWhere = prisma.dealPayment.aggregate.mock.calls[0][0].where;
    expect(paymentWhere.deal).toEqual({ tenantId: 't-1', isDeal: true, assignedUserId: 'u-1', customerId: 'cu-1' });
    expect(paymentWhere.paidAt).toEqual({ gte: new Date('2026-11-30T17:00:00Z'), lt: new Date('2026-12-31T17:00:00Z') });
    expect(prisma.financeTransaction.aggregate.mock.calls[0][0].where).toMatchObject({ tenantId: 't-1', status: 'CONFIRMED', type: 'INCOME', accountId: 'a-1' });
    expect(prisma.lead.aggregate.mock.calls[0][0].where).toMatchObject({ stageId: 'won', assignedUserId: 'u-1' });
  });

  it('tanpa tahapan Won atau penjualan 0 → persentase 0', async () => {
    const { prisma, useCase } = setup({ wonStage: null });
    const result = await useCase.report('t-1', filters());
    expect(prisma.lead.aggregate).not.toHaveBeenCalled();
    expect(result.summary.salesOrder).toEqual({ total: '0.00', count: 0 });
    expect(result.income[0]!.percent).toBe(0);
  });

  it('sales company lain → not found', async () => {
    const { useCase } = setup({ sales: null });
    await expect(useCase.report('t-1', filters({ salesId: 'x' }))).rejects.toThrow('Sales not found');
  });
});

describe('validateFinanceProfitLossQuery', () => {
  it('periode wajib dan maksimal 1 tahun', () => {
    expect(validateFinanceProfitLossQuery({ from: '2026-12-01', to: '2026-12-31', salesId: 'u-1' })).toMatchObject({ salesId: 'u-1' });
    expect(() => validateFinanceProfitLossQuery({ from: '2026-12-01' })).toThrow('to is required');
    expect(() => validateFinanceProfitLossQuery({ from: '2025-01-01', to: '2026-12-31' })).toThrow('maksimal 1 tahun');
  });
});
