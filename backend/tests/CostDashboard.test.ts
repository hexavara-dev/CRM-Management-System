import { jest } from '@jest/globals';
import { Prisma } from '@prisma/client';
import { CostDashboardUseCase, type CostDashboardActor } from '../src/usecases/cost/CostDashboardUseCase.js';
import { validateCostDashboardQuery } from '../src/presentation/validation/costDashboard.js';

const fn = (value?: unknown) => jest.fn<(...args: any[]) => any>().mockResolvedValue(value);
const D = (value: number) => new Prisma.Decimal(value);
const OWNER: CostDashboardActor = { tenantId: 't-1', userId: 'u-1', seeAll: true, canViewFinance: true };
const MEMBER: CostDashboardActor = { tenantId: 't-1', userId: 'u-2', seeAll: false, canViewFinance: false };
const T0 = new Date('2026-01-01T00:00:00Z');

function setup() {
  const prisma: any = {
    costProject: {
      findMany: fn([
        { id: 'p-1', name: 'Gudang', budget: D(1000), status: 'ONGOING', updatedAt: T0 },
        { id: 'p-2', name: 'Ruko', budget: D(500), status: 'FINISH', updatedAt: T0 },
        { id: 'p-3', name: 'Batal', budget: D(9999), status: 'CANCELED', updatedAt: T0 },
      ]),
    },
    costOut: {
      aggregate: jest.fn(async (args: any) =>
        args.where.status === 'APPROVED' ? { _sum: { totalAmount: D(600) } } : { _sum: { totalAmount: D(50) }, _count: { _all: 2 } },
      ),
      groupBy: jest.fn(async (args: any) =>
        args.where.transactionDate
          ? [{ projectId: 'p-2', _sum: { totalAmount: D(100) } }, { projectId: 'p-1', _sum: { totalAmount: D(500) } }]
          : [{ projectId: 'p-1', _sum: { totalAmount: D(1200) } }, { projectId: 'p-2', _sum: { totalAmount: D(100) } }],
      ),
      findMany: fn([
        { transactionDate: new Date('2026-03-10T00:00:00Z'), totalAmount: D(100) },
        { transactionDate: new Date('2026-03-20T00:00:00Z'), totalAmount: D(50) },
        { transactionDate: new Date('2026-12-01T00:00:00Z'), totalAmount: D(450) },
      ]),
    },
    costOutItem: { groupBy: fn([{ categoryId: 'c-1', _sum: { total: D(150) } }, { categoryId: 'c-2', _sum: { total: D(450) } }]) },
    costCategory: { findMany: fn([{ id: 'c-1', name: 'Upah' }, { id: 'c-2', name: 'Material' }]) },
    costWbsItem: {
      findMany: fn([
        { id: 'w-root', projectId: 'p-1', volume: D(0), _count: { children: 2 }, costs: [] },
        { id: 'w-a', projectId: 'p-1', volume: D(10), _count: { children: 0 }, costs: [{ unitCost: D(30) }] },
        { id: 'w-b', projectId: 'p-1', volume: D(10), _count: { children: 0 }, costs: [{ unitCost: D(10) }] },
      ]),
    },
    costProgressReport: { groupBy: fn([{ wbsItemId: 'w-a', _sum: { volume: D(10) } }]) },
    financeAccount: { findMany: fn([{ id: 'a-1', openingBalance: D(1000) }]) },
    financeTransaction: { groupBy: jest.fn(async (args: any) => (args.by.includes('type') ? [{ accountId: 'a-1', type: 'EXPENSE', _sum: { amount: D(300) } }] : [])) },
  };
  return { prisma, useCase: new CostDashboardUseCase(prisma as never) };
}

describe('CostDashboardUseCase', () => {
  it('summarises budget, realization, categories, top projects, progress, trend and statuses', async () => {
    const { prisma, useCase } = setup();
    const result = await useCase.overview(OWNER, { month: '2026-12', year: 2026 });
    expect(result.summary).toEqual({
      budget: '1500.00',
      realization: '600.00',
      request: '50.00',
      requestCount: 2,
      difference: '900.00',
      differencePercent: '60.00',
      financeBalance: '700.00',
    });
    expect(prisma.costOut.aggregate.mock.calls[0][0].where.transactionDate).toEqual({ gte: new Date('2026-12-01T00:00:00Z'), lt: new Date('2027-01-01T00:00:00Z') });
    expect(result.categories.map((row) => [row.name, row.percent])).toEqual([['Material', '75.00'], ['Upah', '25.00']]);
    expect(result.topProjects[0]).toMatchObject({ name: 'Gudang', amount: '500.00', remainingBudget: '-200.00' });
    expect(result.progress).toEqual([{ id: 'p-1', name: 'Gudang', completedItems: 1, itemCount: 2, percent: '75.00' }]);
    expect(result.trend[2]!.amount).toBe('150.00');
    expect(result.trend[11]!.amount).toBe('450.00');
    expect(result.statusCounts.find((row) => row.status === 'CANCELED')?.count).toBe(1);
  });

  it('scopes to member projects and hides the finance balance without finance access', async () => {
    const { prisma, useCase } = setup();
    const result = await useCase.overview(MEMBER, { month: null, year: 2026 });
    expect(prisma.costProject.findMany.mock.calls[0][0].where).toEqual({ tenantId: 't-1', members: { some: { userId: 'u-2' } } });
    expect(prisma.costOut.aggregate.mock.calls[0][0].where.transactionDate).toBeUndefined();
    expect(result.summary.financeBalance).toBeNull();
    expect(prisma.financeAccount.findMany).not.toHaveBeenCalled();
  });
});

describe('cost dashboard query validation', () => {
  it('reads month and year, defaulting to all periods and the current year', () => {
    const now = new Date('2026-12-11T00:00:00Z');
    expect(validateCostDashboardQuery({}, now)).toEqual({ month: null, year: 2026 });
    expect(validateCostDashboardQuery({ month: '2026-03', year: '2025' }, now)).toEqual({ month: '2026-03', year: 2025 });
    expect(validateCostDashboardQuery({ month: 'all' }, now).month).toBeNull();
    expect(() => validateCostDashboardQuery({ month: '2026-13' }, now)).toThrow('Invalid month');
    expect(() => validateCostDashboardQuery({ year: 'abc' }, now)).toThrow('Invalid year');
  });
});
