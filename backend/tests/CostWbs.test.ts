import { jest } from '@jest/globals';
import { CostWbsUseCase, lineCost, type CostWbsActor } from '../src/usecases/cost/CostWbsUseCase.js';

type Mock = jest.Mock<(...args: any[]) => any>;
const fn = (value?: unknown): Mock => jest.fn<(...args: any[]) => any>().mockResolvedValue(value);

const MANAGER: CostWbsActor = { tenantId: 't-1', userId: 'u-pm', seeAll: true, canManage: true };
const MANDOR: CostWbsActor = { tenantId: 't-1', userId: 'u-md', seeAll: false, canManage: false };
const T0 = new Date('2026-01-01T00:00:00Z');

type Row = { id: string; parentId: string | null; volume?: string; sortOrder?: number; costs?: { categoryId: string; unitCost: string; costType: 'PER_ITEM' | 'BORONGAN' }[] };
const item = ({ id, parentId, volume = '0', sortOrder = 0, costs = [] }: Row) => ({
  id,
  parentId,
  description: `Pekerjaan ${id}`,
  volume,
  unit: volume === '0' ? null : 'm3',
  sortOrder,
  createdAt: T0,
  costs: costs.map((cost) => ({ categoryId: cost.categoryId, unitCost: cost.unitCost, category: { costType: cost.costType } })),
});

function setup(rows: ReturnType<typeof item>[] = [], over: { project?: unknown; selected?: number } = {}) {
  const prisma: any = {
    costProject: { findFirst: fn('project' in over ? over.project : { id: 'p-1', name: 'Gudang', budget: '10000000.00' }) },
    costProjectCategory: {
      findMany: fn([
        { category: { id: 'c-mat', name: 'Material', costType: 'PER_ITEM', isActive: true } },
        { category: { id: 'c-bor', name: 'Borongan Tukang', costType: 'BORONGAN', isActive: true } },
      ]),
      count: fn(over.selected ?? 0),
    },
    costWbsItem: {
      findMany: fn(rows),
      findFirst: fn({ id: 'w-1' }),
      create: fn({ id: 'w-new' }),
      update: fn({}),
      delete: fn({}),
    },
    costWbsCost: { deleteMany: fn({}), createMany: fn({}) },
    costScheduleWeek: { deleteMany: fn({}) },
    costScheduleMonth: { deleteMany: fn({}) },
    costTerminAllocation: { count: fn(0), aggregate: fn({ _sum: { volume: null } }) },
    costOut: { count: fn(0), aggregate: fn({ _sum: { totalAmount: '250000.00' } }) },
    costProgressReport: { count: fn(0), aggregate: fn({ _sum: { volume: null } }) },
  };
  prisma.$transaction = jest.fn(async (callback: any) => callback(prisma));
  return { prisma, useCase: new CostWbsUseCase(prisma as never) };
}

describe('CostWbsUseCase', () => {
  it('multiplies per-item costs by volume and keeps lump sums as they are', () => {
    expect(lineCost('PER_ITEM', '1500.50', '2.5').toFixed(2)).toBe('3751.25');
    expect(lineCost('BORONGAN', '2000000', '12').toFixed(2)).toBe('2000000.00');
  });

  it('builds the tree with codes, levels, leaf totals rolled up to parents, and a summary', async () => {
    const { useCase } = setup([
      item({ id: 'b', parentId: null, sortOrder: 1 }),
      item({ id: 'a', parentId: null, sortOrder: 0 }),
      item({ id: 'a2', parentId: 'a', sortOrder: 1, volume: '10', costs: [{ categoryId: 'c-mat', unitCost: '50000', costType: 'PER_ITEM' }] }),
      item({
        id: 'a1',
        parentId: 'a',
        sortOrder: 0,
        volume: '2.5',
        costs: [
          { categoryId: 'c-mat', unitCost: '100000', costType: 'PER_ITEM' },
          { categoryId: 'c-bor', unitCost: '3000000', costType: 'BORONGAN' },
        ],
      }),
      item({ id: 'b1', parentId: 'b', sortOrder: 0, volume: '1', costs: [{ categoryId: 'c-bor', unitCost: '8000000', costType: 'BORONGAN' }] }),
    ]);
    const result = await useCase.tree(MANAGER, 'p-1');
    expect(result.items.map((row) => [row.code, row.id, row.level, row.isLeaf, row.total])).toEqual([
      ['1', 'a', 1, false, '3750000.00'],
      ['1.1', 'a1', 2, true, '3250000.00'],
      ['1.2', 'a2', 2, true, '500000.00'],
      ['2', 'b', 1, false, '8000000.00'],
      ['2.1', 'b1', 2, true, '8000000.00'],
    ]);
    expect(result.items[1]!.costs).toEqual([
      { categoryId: 'c-mat', unitCost: '100000.00', total: '250000.00' },
      { categoryId: 'c-bor', unitCost: '3000000.00', total: '3000000.00' },
    ]);
    expect(result.summary).toEqual({
      totalRab: '11750000.00', budget: '10000000.00', difference: '-1750000.00', costLimit: '11750000.00', marginAmount: '0.00',
      itemCount: 5, leafCount: 3, realization: null, progress: null,
    });
    expect(result.categories.map((category) => [category.id, category.total])).toEqual([
      ['c-mat', '750000.00'],
      ['c-bor', '11000000.00'],
    ]);
  });

  it('limits mandor to projects they are a member of and blocks changes', async () => {
    const { prisma, useCase } = setup();
    await useCase.tree(MANDOR, 'p-1');
    expect(prisma.costProject.findFirst.mock.calls[0]![0].where).toEqual({ id: 'p-1', tenantId: 't-1', members: { some: { userId: 'u-md' } } });
    await expect(useCase.create(MANDOR, 'p-1', { description: 'X' })).rejects.toThrow(/Unauthorized/);
    await expect(useCase.update(MANDOR, 'p-1', 'w-1', { description: 'X' })).rejects.toThrow(/Unauthorized/);
    await expect(useCase.remove(MANDOR, 'p-1', 'w-1')).rejects.toThrow(/Unauthorized/);
    await expect(useCase.move(MANDOR, 'p-1', 'w-1', 'up')).rejects.toThrow(/Unauthorized/);
    expect(prisma.costWbsItem.create).not.toHaveBeenCalled();
  });

  it('treats hidden or other-company projects as missing', async () => {
    const { prisma, useCase } = setup([], { project: null });
    await expect(useCase.tree(MANAGER, 'p-9')).rejects.toThrow(/Proyek not found/);
    await expect(useCase.create(MANAGER, 'p-9', { description: 'X' })).rejects.toThrow(/Proyek not found/);
    expect(prisma.costProject.findFirst.mock.calls[0]![0].where).toEqual({ id: 'p-9', tenantId: 't-1' });
    expect(prisma.costWbsItem.create).not.toHaveBeenCalled();
  });

  it('adds a top-level item at the end with costs of project categories', async () => {
    const { prisma, useCase } = setup([item({ id: 'a', parentId: null, sortOrder: 0 }), item({ id: 'b', parentId: null, sortOrder: 4 })], { selected: 1 });
    await useCase.create(MANAGER, 'p-1', { description: 'Atap', volume: 3, unit: 'm2', costs: [{ categoryId: 'c-mat', unitCost: 1000 }] });
    expect(prisma.costWbsItem.create.mock.calls[0]![0].data).toEqual({
      projectId: 'p-1', parentId: null, description: 'Atap', volume: 0, unit: null, sortOrder: 5, createdById: 'u-pm',
    });
    expect(prisma.costWbsItem.create.mock.calls[1]![0].data).toEqual({
      projectId: 'p-1', parentId: 'w-new', description: 'Atap', volume: 3, unit: 'm2', sortOrder: 0, createdById: 'u-pm',
    });
    expect(prisma.costProjectCategory.count.mock.calls[0]![0].where).toEqual({ projectId: 'p-1', categoryId: { in: ['c-mat'] } });
    expect(prisma.costWbsCost.createMany).toHaveBeenCalledWith({ data: [{ wbsItemId: 'w-new', categoryId: 'c-mat', unitCost: 1000 }] });
  });

  it('turns a leaf into a parent by clearing its volume and costs', async () => {
    const { prisma, useCase } = setup([item({ id: 'a', parentId: null, volume: '5', costs: [{ categoryId: 'c-mat', unitCost: '1', costType: 'PER_ITEM' }] })]);
    await useCase.create(MANAGER, 'p-1', { parentId: 'a', description: 'Sub' });
    expect(prisma.costWbsCost.deleteMany).toHaveBeenCalledWith({ where: { wbsItemId: 'a' } });
    expect(prisma.costScheduleWeek.deleteMany).toHaveBeenCalledWith({ where: { wbsItemId: 'a' } });
    expect(prisma.costWbsItem.update).toHaveBeenCalledWith({ where: { id: 'a' }, data: { volume: 0, unit: null } });
    expect(prisma.costWbsItem.create.mock.calls[0]![0].data).toMatchObject({ parentId: 'a', sortOrder: 0 });
  });

  it('rejects unknown parents, a sixth level, and categories outside the project', async () => {
    const chain = ['l1', 'l2', 'l3', 'l4', 'l5'].map((id, index, ids) => item({ id, parentId: index ? ids[index - 1]! : null }));
    const { prisma, useCase } = setup(chain, { selected: 0 });
    await expect(useCase.create(MANAGER, 'p-1', { parentId: 'other', description: 'X' })).rejects.toThrow(/Pekerjaan induk not found/);
    await expect(useCase.create(MANAGER, 'p-1', { parentId: 'l5', description: 'X' })).rejects.toThrow(/maksimal 5 tingkat/);
    await expect(useCase.create(MANAGER, 'p-1', { parentId: 'l4', description: 'X', costs: [{ categoryId: 'c-x', unitCost: 1 }] })).rejects.toThrow(
      /kategori CBS yang dipakai proyek/
    );
    await expect(
      useCase.create(MANAGER, 'p-1', { description: 'X', costs: [{ categoryId: 'c-mat', unitCost: 1 }, { categoryId: 'c-mat', unitCost: 2 }] })
    ).rejects.toThrow(/tidak boleh ganda/);
    expect(prisma.costWbsItem.create).not.toHaveBeenCalled();
  });

  it('updates leaf fields and replaces its costs, but not costs of parents', async () => {
    const { prisma, useCase } = setup([item({ id: 'a', parentId: null }), item({ id: 'a1', parentId: 'a', volume: '1' })], { selected: 1 });
    await useCase.update(MANAGER, 'p-1', 'a1', { description: 'Baru', volume: 2, costs: [{ categoryId: 'c-bor', unitCost: 500 }] });
    expect(prisma.costWbsItem.update).toHaveBeenCalledWith({ where: { id: 'a1' }, data: { description: 'Baru', volume: 2 } });
    expect(prisma.costWbsCost.deleteMany).toHaveBeenCalledWith({ where: { wbsItemId: 'a1' } });
    expect(prisma.costWbsCost.createMany).toHaveBeenCalledWith({ data: [{ wbsItemId: 'a1', categoryId: 'c-bor', unitCost: 500 }] });

    await useCase.update(MANAGER, 'p-1', 'a', { description: 'Induk' });
    await expect(useCase.update(MANAGER, 'p-1', 'a', { costs: [] })).rejects.toThrow(/hanya untuk pekerjaan paling bawah/);
    await expect(useCase.update(MANAGER, 'p-1', 'a', { volume: 1 })).rejects.toThrow(/hanya untuk pekerjaan paling bawah/);
    await expect(useCase.update(MANAGER, 'p-1', 'zz', { description: 'X' })).rejects.toThrow(/Pekerjaan not found/);
  });

  it('moves items among siblings and renumbers their order', async () => {
    const { prisma, useCase } = setup([
      item({ id: 'a', parentId: null, sortOrder: 0 }),
      item({ id: 'b', parentId: null, sortOrder: 0 }),
      item({ id: 'c', parentId: null, sortOrder: 7 }),
    ]);
    await useCase.move(MANAGER, 'p-1', 'c', 'up');
    expect(prisma.costWbsItem.update.mock.calls.map((call: any) => [call[0].where.id, call[0].data.sortOrder])).toEqual([
      ['c', 1],
      ['b', 2],
    ]);
    await expect(useCase.move(MANAGER, 'p-1', 'a', 'up')).rejects.toThrow(/paling atas/);
    await expect(useCase.move(MANAGER, 'p-1', 'c', 'down')).rejects.toThrow(/paling bawah/);
  });

  it('moves an item under another parent and appends it last', async () => {
    const { prisma, useCase } = setup([
      item({ id: 'a', parentId: null, sortOrder: 0 }),
      item({ id: 'a1', parentId: 'a', sortOrder: 4, volume: '1' }),
      item({ id: 'b', parentId: null, sortOrder: 1 }),
      item({ id: 'b1', parentId: 'b', sortOrder: 0, volume: '1' }),
    ]);
    const result = await useCase.reparent(MANAGER, 'p-1', 'b1', 'a');
    expect(prisma.costWbsItem.update).toHaveBeenCalledWith({ where: { id: 'b1' }, data: { parentId: 'a', sortOrder: 5 } });
    expect(prisma.costWbsCost.deleteMany).not.toHaveBeenCalled();
    expect(result.summary.realization).toBe('250000.00');
  });

  it('turns a leaf target into a parent and rejects invalid targets', async () => {
    const { prisma, useCase } = setup([
      item({ id: 'a', parentId: null, sortOrder: 0 }),
      item({ id: 'a1', parentId: 'a', sortOrder: 0 }),
      item({ id: 'b', parentId: null, sortOrder: 1, volume: '2', costs: [{ categoryId: 'c-mat', unitCost: '1000', costType: 'PER_ITEM' }] }),
    ]);
    await useCase.reparent(MANAGER, 'p-1', 'a1', 'b');
    expect(prisma.costWbsCost.deleteMany).toHaveBeenCalledWith({ where: { wbsItemId: 'b' } });
    await expect(useCase.reparent(MANAGER, 'p-1', 'a', 'a1')).rejects.toThrow(/sub-pekerjaannya/);
    await expect(useCase.reparent(MANAGER, 'p-1', 'a', 'a')).rejects.toThrow(/sub-pekerjaannya/);
    await expect(useCase.reparent(MANAGER, 'p-1', 'a1', 'a')).rejects.toThrow(/sudah berada/);
    await expect(useCase.reparent(MANAGER, 'p-1', 'a1', 'zz')).rejects.toThrow(/induk not found/);
    await expect(useCase.reparent(MANDOR, 'p-1', 'a1', null)).rejects.toThrow();
  });

  it('cuts the cost limit by the margin for RAB projects', async () => {
    const { useCase } = setup([item({ id: 'a', parentId: null, volume: '1', costs: [{ categoryId: 'c-bor', unitCost: '10000000', costType: 'BORONGAN' }] })], {
      project: { id: 'p-1', name: 'Gudang', budget: '10000000.00', budgetType: 'RAB', marginPercent: '30.00' },
    });
    const result = await useCase.tree(MANAGER, 'p-1');
    expect(result.project).toMatchObject({ budgetType: 'RAB', marginPercent: '30.00' });
    expect(result.summary).toMatchObject({ totalRab: '10000000.00', costLimit: '7000000.00', marginAmount: '3000000.00' });
  });

  it('places an item at a position among siblings, within or across parents', async () => {
    const rows = () => [
      item({ id: 'a', parentId: null, sortOrder: 0 }),
      item({ id: 'a1', parentId: 'a', sortOrder: 0, volume: '1' }),
      item({ id: 'a2', parentId: 'a', sortOrder: 1, volume: '1' }),
      item({ id: 'a3', parentId: 'a', sortOrder: 2, volume: '1' }),
      item({ id: 'b', parentId: null, sortOrder: 1 }),
      item({ id: 'b1', parentId: 'b', sortOrder: 0, volume: '1' }),
    ];
    const same = setup(rows());
    await same.useCase.place(MANAGER, 'p-1', 'a3', 'a', 0);
    expect(same.prisma.costWbsItem.update).toHaveBeenCalledWith({ where: { id: 'a3' }, data: { parentId: 'a', sortOrder: 0 } });
    expect(same.prisma.costWbsItem.update).toHaveBeenCalledWith({ where: { id: 'a1' }, data: { sortOrder: 1 } });
    expect(same.prisma.costWbsItem.update).toHaveBeenCalledWith({ where: { id: 'a2' }, data: { sortOrder: 2 } });

    const across = setup(rows());
    await across.useCase.place(MANAGER, 'p-1', 'b1', 'a', 1);
    expect(across.prisma.costWbsItem.update).toHaveBeenCalledWith({ where: { id: 'b1' }, data: { parentId: 'a', sortOrder: 1 } });
    expect(across.prisma.costWbsItem.update).toHaveBeenCalledWith({ where: { id: 'a3' }, data: { sortOrder: 3 } });

    const top = setup(rows());
    await top.useCase.place(MANAGER, 'p-1', 'a1', null, 99);
    expect(top.prisma.costWbsItem.update).toHaveBeenCalledWith({ where: { id: 'a1' }, data: { parentId: null, sortOrder: 2 } });
  });

  it('rejects invalid drag & drop targets', async () => {
    const { useCase } = setup([
      item({ id: 'a', parentId: null, sortOrder: 0 }),
      item({ id: 'a1', parentId: 'a', sortOrder: 0 }),
    ]);
    await expect(useCase.place(MANAGER, 'p-1', 'a', 'a1', 0)).rejects.toThrow(/sub-pekerjaannya/);
    await expect(useCase.place(MANAGER, 'p-1', 'a1', 'zz', 0)).rejects.toThrow(/induk not found/);
    await expect(useCase.place(MANAGER, 'p-1', 'zz', null, 0)).rejects.toThrow(/not found/);
    await expect(useCase.place(MANDOR, 'p-1', 'a1', null, 0)).rejects.toThrow();
  });

  it('rejects a move that would exceed the depth limit', async () => {
    const { useCase } = setup([
      item({ id: 'l1', parentId: null }),
      item({ id: 'l2', parentId: 'l1' }),
      item({ id: 'l3', parentId: 'l2' }),
      item({ id: 'l4', parentId: 'l3' }),
      item({ id: 'x', parentId: null }),
      item({ id: 'x1', parentId: 'x' }),
    ]);
    await expect(useCase.reparent(MANAGER, 'p-1', 'x', 'l4')).rejects.toThrow(/maksimal 5 tingkat/);
  });

  it('protects WBS items that already have progress reports', async () => {
    const { prisma, useCase } = setup([item({ id: 'a', parentId: null, volume: '10' }), item({ id: 'b', parentId: 'a', volume: '4' })]);
    prisma.costProgressReport.count.mockResolvedValue(3);
    await expect(useCase.remove(MANAGER, 'p-1', 'a')).rejects.toThrow('Conflict: pekerjaan ini sudah memiliki 3 laporan progres');
    expect(prisma.costProgressReport.count).toHaveBeenCalledWith({ where: { wbsItemId: { in: ['a', 'b'] } } });
    await expect(useCase.create(MANAGER, 'p-1', { parentId: 'b', description: 'Sub' })).rejects.toThrow('sudah memiliki 3 laporan progres');
    prisma.costProgressReport.aggregate.mockResolvedValue({ _sum: { volume: '3.500' } });
    await expect(useCase.update(MANAGER, 'p-1', 'b', { volume: 3 })).rejects.toThrow('sudah dilaporkan 3.500 di progres');
    expect(prisma.costWbsItem.delete).not.toHaveBeenCalled();
    expect(prisma.costWbsItem.update).not.toHaveBeenCalled();
  });

  it('keeps termin allocations valid', async () => {
    const { prisma, useCase } = setup([item({ id: 'a', parentId: null, volume: '10' })]);
    prisma.costTerminAllocation.count.mockResolvedValue(2);
    await expect(useCase.create(MANAGER, 'p-1', { parentId: 'a', description: 'Sub' })).rejects.toThrow(/Conflict: "Pekerjaan a" sudah dialokasikan ke 2 termin/);
    expect(prisma.costWbsCost.deleteMany).not.toHaveBeenCalled();

    prisma.costTerminAllocation.aggregate.mockResolvedValue({ _sum: { volume: '6.000' } });
    await expect(useCase.update(MANAGER, 'p-1', 'a', { volume: 5.5 })).rejects.toThrow(/sudah dialokasikan 6.000/);
    expect(prisma.costTerminAllocation.aggregate).toHaveBeenCalledWith({ where: { wbsItemId: 'a' }, _sum: { volume: true } });
    await useCase.update(MANAGER, 'p-1', 'a', { volume: 6 });
    expect(prisma.costWbsItem.update).toHaveBeenCalledWith({ where: { id: 'a' }, data: { volume: 6 } });
  });

  it('protects WBS items that already have cost outs', async () => {
    const { prisma, useCase } = setup([item({ id: 'a', parentId: null }), item({ id: 'b', parentId: 'a' }), item({ id: 'c', parentId: 'b' })]);
    prisma.costOut.count.mockResolvedValue(2);
    await expect(useCase.remove(MANAGER, 'p-1', 'a')).rejects.toThrow('Conflict: pekerjaan ini sudah memiliki 2 pengeluaran');
    expect(prisma.costOut.count).toHaveBeenCalledWith({ where: { wbsItemId: { in: ['a', 'b', 'c'] } } });
    expect(prisma.costWbsItem.delete).not.toHaveBeenCalled();
    await expect(useCase.create(MANAGER, 'p-1', { parentId: 'c', description: 'Sub' })).rejects.toThrow('tidak bisa diberi sub-pekerjaan');
    expect(prisma.costWbsCost.deleteMany).not.toHaveBeenCalled();
  });

  it('deletes items of the project only', async () => {
    const { prisma, useCase } = setup();
    await useCase.remove(MANAGER, 'p-1', 'w-1');
    expect(prisma.costWbsItem.findFirst.mock.calls[0]![0].where).toEqual({ id: 'w-1', projectId: 'p-1' });
    expect(prisma.costWbsItem.delete).toHaveBeenCalledWith({ where: { id: 'w-1' } });
    prisma.costWbsItem.findFirst.mockResolvedValue(null);
    await expect(useCase.remove(MANAGER, 'p-1', 'w-other')).rejects.toThrow(/Pekerjaan not found/);
  });
});

describe('cost WBS validation', () => {
  it('reads create and update bodies', async () => {
    const { validateCostWbsInput, validateCostWbsUpdate, validateWbsMove } = await import('../src/presentation/validation/costWbs.js');
    expect(
      validateCostWbsInput({ parentId: 'w-1', description: ' Galian ', volume: 12.125, unit: ' m3 ', costs: [{ categoryId: 'c-1', unitCost: 85000.5 }] })
    ).toEqual({ parentId: 'w-1', description: 'Galian', volume: 12.125, unit: 'm3', costs: [{ categoryId: 'c-1', unitCost: 85000.5 }] });
    expect(validateCostWbsUpdate({ unit: '', costs: [] })).toEqual({ unit: null, costs: [] });
    expect(validateWbsMove({ direction: 'down' })).toBe('down');
  });

  it('rejects bad bodies', async () => {
    const { validateCostWbsInput, validateCostWbsUpdate, validateWbsMove, validateWbsReparent } = await import('../src/presentation/validation/costWbs.js');
    expect(() => validateCostWbsInput({})).toThrow(/description is required/);
    expect(() => validateCostWbsInput({ description: '  ' })).toThrow(/cannot be empty/);
    expect(() => validateCostWbsInput({ description: 'A', volume: -1 })).toThrow(/at least 0/);
    expect(() => validateCostWbsInput({ description: 'A', volume: 1.2345 })).toThrow(/maksimal 3 angka/);
    expect(() => validateCostWbsInput({ description: 'A', costs: [{ categoryId: 'c', unitCost: 1.005 }] })).toThrow(/maksimal 2 angka/);
    expect(() => validateCostWbsInput({ description: 'A', costs: [{ categoryId: 'c', unitCost: -5 }] })).toThrow(/at least 0/);
    expect(() => validateCostWbsInput({ description: 'A', costs: [{ categoryId: 'c', unitCost: 1 }, { categoryId: 'c', unitCost: 2 }] })).toThrow(/ganda/);
    expect(() => validateCostWbsInput({ description: 'A', costs: [{ unitCost: 1 }] })).toThrow(/categoryId is required/);
    expect(() => validateCostWbsUpdate({ parentId: 'w-2' })).toThrow(/Unsupported field/);
    expect(() => validateCostWbsInput({ description: 'A', projectId: 'p-2' })).toThrow(/Unsupported field/);
    expect(() => validateWbsMove({ direction: 'left' })).toThrow(/direction must be one of/);
    expect(validateWbsReparent({ parentId: null })).toBeNull();
    expect(validateWbsReparent({ parentId: 'w-2' })).toBe('w-2');
    expect(() => validateWbsReparent({})).toThrow();
  });
});
