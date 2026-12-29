import { jest } from '@jest/globals';
import { Prisma } from '@prisma/client';
import { compare, CostReportUseCase, type CostReportActor } from '../src/usecases/cost/CostReportUseCase.js';

type Mock = jest.Mock<(...args: any[]) => any>;
const fn = (value?: unknown): Mock => jest.fn<(...args: any[]) => any>().mockResolvedValue(value);

const PM: CostReportActor = { tenantId: 't-1', userId: 'u-pm', seeAll: true };
const MEMBER: CostReportActor = { tenantId: 't-1', userId: 'u-m', seeAll: false };
const T0 = new Date('2026-01-01T00:00:00Z');

const wbsItem = (id: string, parentId: string | null, volume: string, costs: [string, string][] = []) => ({
  id,
  parentId,
  description: `Pekerjaan ${id}`,
  volume,
  unit: 'm3',
  sortOrder: 0,
  createdAt: T0,
  costs: costs.map(([categoryId, unitCost]) => ({ categoryId, unitCost, category: { costType: 'PER_ITEM' } })),
});
// g: 10 × (Material 50.000 + Upah 10.000) = 600.000; u: 2 × Material 100.000 = 200.000. RAB 800.000.
const ITEMS = [wbsItem('root', null, '0'), wbsItem('g', 'root', '10', [['c-mat', '50000'], ['c-up', '10000']]), wbsItem('u', 'root', '2', [['c-mat', '100000']])];
const CATEGORIES = [
  { category: { id: 'c-mat', name: 'Material', costType: 'PER_ITEM', isActive: true } },
  { category: { id: 'c-up', name: 'Upah', costType: 'PER_ITEM', isActive: true } },
];
const outItem = (wbsItemId: string, status: string, categoryId: string, total: string, name = 'Material') => ({
  categoryId,
  total,
  category: { id: categoryId, name, costType: 'PER_ITEM' },
  costOut: { wbsItemId, status },
});
const OUT_ITEMS = [
  outItem('g', 'APPROVED', 'c-mat', '450000'),
  outItem('g', 'IN_REVIEW', 'c-up', '30000', 'Upah'),
  outItem('u', 'APPROVED', 'c-mat', '250000'),
  outItem('u', 'APPROVED', 'c-alat', '20000', 'Alat'),
];

function setup(over: { project?: unknown } = {}) {
  const project = 'project' in over ? over.project : { id: 'p-1', name: 'Gudang', budget: '1000000.00', progress: '40.00' };
  const prisma: any = {
    costProject: { findFirst: fn(project) },
    costProjectCategory: { findMany: fn(CATEGORIES) },
    costWbsItem: { findMany: fn(ITEMS) },
    costOutItem: { findMany: fn(OUT_ITEMS) },
    costOut: {
      findMany: fn([
        {
          id: 'o-1',
          activityName: 'Beli pasir',
          transactionDate: new Date('2026-02-01T00:00:00Z'),
          totalAmount: '450000.00',
          status: 'APPROVED',
          notaFileUrl: '/uploads/t-1/cost/p-1/nota.pdf',
          vendor: { name: 'CV Pasir' },
          items: [{ categoryId: 'c-mat', total: '450000', category: { name: 'Material' } }],
        },
        {
          id: 'o-2',
          activityName: 'Upah harian',
          transactionDate: new Date('2026-02-03T00:00:00Z'),
          totalAmount: '30000.00',
          status: 'PENDING',
          notaFileUrl: '/uploads/t-1/cost/p-1/nota2.pdf',
          vendor: { name: 'Mandor A' },
          items: [{ categoryId: 'c-up', total: '30000', category: { name: 'Upah' } }],
        },
      ]),
    },
    costTermin: { aggregate: fn({ _sum: { nominal: '150000.00' } }) },
    costAddendum: { findFirst: fn(null) },
    costIn: { aggregate: fn({ _sum: { amount: '300000.00' } }) },
    costProgressReport: { groupBy: fn([{ wbsItemId: 'g', _sum: { volume: '4.000' } }]) },
  };
  return { prisma, useCase: new CostReportUseCase(prisma as never) };
}

describe('compare', () => {
  it('computes remaining, usage and the over-budget flag', () => {
    expect(compare(new Prisma.Decimal(200), new Prisma.Decimal(250), new Prisma.Decimal(5))).toEqual({
      rab: '200.00',
      limit: '200.00',
      actual: '250.00',
      pending: '5.00',
      remaining: '-50.00',
      usage: '125.00',
      overBudget: true,
    });
  });

  it('compares against the RAB after margin', () => {
    // RAB 200 dengan margin 30% -> batas biaya 140; aktual 150 melebihi batas walau masih di bawah RAB.
    expect(compare(new Prisma.Decimal(200), new Prisma.Decimal(150), new Prisma.Decimal(0), new Prisma.Decimal(30))).toMatchObject({
      rab: '200.00',
      limit: '140.00',
      remaining: '-10.00',
      overBudget: true,
    });
  });

  it('leaves usage empty without RAB', () => {
    expect(compare(new Prisma.Decimal(0), new Prisma.Decimal(10), new Prisma.Decimal(0)).usage).toBeNull();
  });
});

describe('CostReportUseCase.overview', () => {
  it('counts only approved spending as actual and keeps pending separate', async () => {
    const { useCase, prisma } = setup();
    const result = await useCase.overview(PM, 'p-1');

    expect(result.summary).toMatchObject({
      budget: '1000000.00',
      adendum: '150000.00',
      contractValue: '1150000.00',
      costIn: '300000.00',
      progress: '40.00',
      rab: '800000.00',
      actual: '720000.00',
      pending: '30000.00',
      remaining: '80000.00',
      usage: '90.00',
      overBudget: false,
    });
    expect(prisma.costOutItem.findMany.mock.calls[0][0].where).toEqual({ costOut: { projectId: 'p-1', status: { in: ['APPROVED', 'PENDING', 'IN_REVIEW'] } } });
    expect(prisma.costTermin.aggregate.mock.calls[0][0].where).toEqual({ projectId: 'p-1', category: 'ADENDUM' });
  });

  it('reports per CBS category, including categories used only by spending', async () => {
    const { useCase } = setup();
    const { categories } = await useCase.overview(PM, 'p-1');

    expect(categories).toEqual([
      expect.objectContaining({ id: 'c-mat', rab: '700000.00', actual: '700000.00', pending: '0.00', usage: '100.00', overBudget: false }),
      expect.objectContaining({ id: 'c-up', rab: '100000.00', actual: '0.00', pending: '30000.00' }),
      expect.objectContaining({ id: 'c-alat', name: 'Alat', rab: '0.00', actual: '20000.00', usage: null, overBudget: true }),
    ]);
  });

  it('rolls item amounts up the WBS tree and adds physical progress for leaves', async () => {
    const { useCase } = setup();
    const { items } = await useCase.overview(PM, 'p-1');

    expect(items.map((item) => [item.code, item.rab, item.actual, item.pending, item.overBudget, item.progress])).toEqual([
      ['1', '800000.00', '720000.00', '30000.00', false, null],
      ['1.1', '600000.00', '450000.00', '30000.00', false, '40.00'],
      ['1.2', '200000.00', '270000.00', '0.00', true, '0.00'],
    ]);
  });

  it('limits non-managers to member projects and hides other companies', async () => {
    const { useCase, prisma } = setup({ project: null });

    await expect(useCase.overview(MEMBER, 'p-x')).rejects.toThrow('not found');
    expect(prisma.costProject.findFirst.mock.calls[0][0].where).toEqual({ id: 'p-x', tenantId: 't-1', members: { some: { userId: 'u-m' } } });
    expect(prisma.costOutItem.findMany).not.toHaveBeenCalled();
  });
});

describe('CostReportUseCase.itemDetail', () => {
  it('breaks one leaf down by category and lists approved spending', async () => {
    const { useCase, prisma } = setup();
    const result = await useCase.itemDetail(PM, 'p-1', 'g');

    expect(result.item).toMatchObject({ code: '1.1', rab: '600000.00', actual: '450000.00', pending: '30000.00', remaining: '150000.00', usage: '75.00' });
    expect(result.categories).toEqual([
      expect.objectContaining({ id: 'c-mat', name: 'Material', rab: '500000.00', actual: '450000.00' }),
      expect.objectContaining({ id: 'c-up', name: 'Upah', rab: '100000.00', actual: '0.00', pending: '30000.00' }),
    ]);
    expect(result.costOuts).toEqual([
      { id: 'o-1', activityName: 'Beli pasir', transactionDate: '2026-02-01', vendorName: 'CV Pasir', totalAmount: '450000.00', notaFileUrl: '/uploads/t-1/cost/p-1/nota.pdf' },
    ]);
    expect(prisma.costOut.findMany.mock.calls[0][0].where).toEqual({ projectId: 'p-1', wbsItemId: 'g', status: { in: ['APPROVED', 'PENDING', 'IN_REVIEW'] } });
  });

  it('rejects items outside the project and parent items', async () => {
    const { useCase, prisma } = setup();

    await expect(useCase.itemDetail(PM, 'p-1', 'other')).rejects.toThrow('not found');
    await expect(useCase.itemDetail(PM, 'p-1', 'root')).rejects.toThrow('Invalid');
    expect(prisma.costOut.findMany).not.toHaveBeenCalled();
  });

  it('hides projects the actor cannot see', async () => {
    const { useCase } = setup({ project: null });
    await expect(useCase.itemDetail(MEMBER, 'p-1', 'g')).rejects.toThrow('not found');
  });
});
