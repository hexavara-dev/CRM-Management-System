import { jest } from '@jest/globals';
import type { CostWbsActor } from '../src/usecases/cost/CostWbsUseCase.js';
import { CostTerminUseCase } from '../src/usecases/cost/CostTerminUseCase.js';

type Mock = jest.Mock<(...args: any[]) => any>;
const fn = (value?: unknown): Mock => jest.fn<(...args: any[]) => any>().mockResolvedValue(value);

const MANAGER: CostWbsActor = { tenantId: 't-1', userId: 'u-pm', seeAll: true, canManage: true };
const MANDOR: CostWbsActor = { tenantId: 't-1', userId: 'u-md', seeAll: false, canManage: false };
const T0 = new Date('2026-01-01T00:00:00Z');

const wbsItem = (id: string, parentId: string | null, volume: string, unitCost?: string) => ({
  id,
  parentId,
  description: `Pekerjaan ${id}`,
  volume,
  unit: 'm3',
  sortOrder: 0,
  createdAt: T0,
  costs: unitCost ? [{ categoryId: 'c-1', unitCost, category: { costType: 'PER_ITEM' } }] : [],
});

const termin = (id: string, category: 'TERMIN' | 'ADENDUM', sequence: number, nominal: string, percent: string | null = null, allocations: { wbsItemId: string; volume: string }[] = []) => ({
  id,
  category,
  sequence,
  description: null,
  nominal,
  progressPercent: percent,
  allocations,
});

function setup(over: { byProgress?: boolean; project?: unknown; termins?: unknown[]; siblings?: unknown[]; wbsRows?: unknown[]; terminRow?: unknown } = {}) {
  const project = 'project' in over ? over.project : { id: 'p-1', name: 'Gudang', budget: '1000000.00', isTerminByProgress: over.byProgress ?? false };
  const prisma: any = {
    costProject: { findFirst: fn(project) },
    costProjectCategory: { findMany: fn([{ category: { id: 'c-1', name: 'Material', costType: 'PER_ITEM', isActive: true } }]) },
    costTermin: {
      // findMany dipakai untuk daftar overview (select allocations) dan saudara satu kategori.
      findMany: jest.fn(async (args: any) => (args.select?.allocations ? (over.termins ?? []) : (over.siblings ?? []))),
      findFirst: fn('terminRow' in over ? over.terminRow : { id: 't-x', category: 'TERMIN' }),
      create: fn({}),
      update: fn({}),
      delete: fn({}),
      // Adendum lama yang masih tersimpan sebagai termin ikut menambah nilai kontrak.
      aggregate: jest.fn(async () => ({ _sum: { nominal: (over.termins ?? []).filter((row: any) => row.category === 'ADENDUM').reduce((sum: number, row: any) => sum + Number(row.nominal), 0) } })),
    },
    costAddendum: { findFirst: fn(null) },
    costTerminAllocation: { deleteMany: fn({}), createMany: fn({}) },
    costInAllocation: { count: fn(0), aggregate: fn({ _sum: { amount: null } }) },
    costWbsItem: { findMany: jest.fn(async (args: any) => (args.select?._count ? (over.wbsRows ?? []) : [])) },
  };
  prisma.$transaction = jest.fn(async (callback: any) => callback(prisma));
  return { prisma, useCase: new CostTerminUseCase(prisma as never) };
}

describe('CostTerminUseCase', () => {
  it('numbers termins per category and computes planned values, remaining volume and a summary', async () => {
    const { prisma, useCase } = setup({
      termins: [
        termin('t1', 'TERMIN', 1, '400000.00', null, [{ wbsItemId: 'g', volume: '4.000' }]),
        termin('t2', 'TERMIN', 3, '500000.00', null, [{ wbsItemId: 'g', volume: '2.500' }]),
        termin('a1', 'ADENDUM', 1, '150000.00'),
      ],
    });
    // Galian 10 m3 × 50.000 = 500.000; Urugan belum dialokasikan.
    prisma.costWbsItem.findMany.mockImplementation(async () => [wbsItem('root', null, '0'), wbsItem('g', 'root', '10', '50000'), wbsItem('u', 'root', '2', '1000')]);
    const result = await useCase.overview(MANAGER, 'p-1');
    expect(result.termins.map((row) => [row.label, row.plannedValue])).toEqual([
      ['Termin 1', '200000.00'],
      ['Termin 2', '125000.00'],
      ['Adendum 1', '0.00'],
    ]);
    expect(result.leaves.map((leaf) => [leaf.code, leaf.allocated, leaf.remaining])).toEqual([
      ['1.1', '6.500', '3.500'],
      ['1.2', '0.000', '2.000'],
    ]);
    expect(result.summary).toEqual({
      budget: '1000000.00',
      totalTermin: '900000.00',
      totalAdendum: '150000.00',
      contractValue: '1150000.00',
      terminDifference: '100000.00',
      unallocatedItems: 2,
    });
  });

  it('limits mandor to member projects and blocks changes', async () => {
    const { prisma, useCase } = setup();
    await useCase.overview(MANDOR, 'p-1');
    expect(prisma.costProject.findFirst.mock.calls[0]![0].where).toEqual({ id: 'p-1', tenantId: 't-1', members: { some: { userId: 'u-md' } } });
    await expect(useCase.create(MANDOR, 'p-1', { category: 'TERMIN', nominal: 1 })).rejects.toThrow(/Unauthorized/);
    await expect(useCase.update(MANDOR, 'p-1', 't-x', { nominal: 1 })).rejects.toThrow(/Unauthorized/);
    await expect(useCase.remove(MANDOR, 'p-1', 't-x')).rejects.toThrow(/Unauthorized/);
    await expect(useCase.setAllocations(MANDOR, 'p-1', 't-x', [])).rejects.toThrow(/Unauthorized/);
    expect(prisma.costTermin.create).not.toHaveBeenCalled();
  });

  it('treats hidden projects and other-project termins as missing', async () => {
    const hidden = setup({ project: null });
    await expect(hidden.useCase.overview(MANAGER, 'p-9')).rejects.toThrow(/Proyek not found/);
    await expect(hidden.useCase.create(MANAGER, 'p-9', { category: 'TERMIN', nominal: 1 })).rejects.toThrow(/Proyek not found/);
    const other = setup({ terminRow: null });
    await expect(other.useCase.update(MANAGER, 'p-1', 't-other', { nominal: 1 })).rejects.toThrow(/Termin not found/);
    await expect(other.useCase.remove(MANAGER, 'p-1', 't-other')).rejects.toThrow(/Termin not found/);
    expect(other.prisma.costTermin.findFirst.mock.calls[0]![0].where).toEqual({ id: 't-other', projectId: 'p-1' });
    expect(other.prisma.costTermin.delete).not.toHaveBeenCalled();
  });

  it('adds termins at the end of their category without a percentage on non-progress projects', async () => {
    const { prisma, useCase } = setup({ siblings: [{ id: 'a', sequence: 1, progressPercent: null }, { id: 'b', sequence: 4, progressPercent: null }] });
    await useCase.create(MANAGER, 'p-1', { category: 'TERMIN', nominal: 250000, description: 'DP' });
    expect(prisma.costTermin.create.mock.calls[0]![0].data).toEqual({
      projectId: 'p-1', category: 'TERMIN', sequence: 5, description: 'DP', nominal: 250000, progressPercent: null, createdById: 'u-pm',
    });
    await expect(useCase.create(MANAGER, 'p-1', { category: 'TERMIN', nominal: 1, progressPercent: 30 })).rejects.toThrow(/hanya untuk termin di proyek berbasis progress/);
  });

  it('requires increasing percentages for termins of progress-based projects, but not for adendum', async () => {
    const siblings = [
      { id: 't1', sequence: 1, progressPercent: '30.00' },
      { id: 't2', sequence: 2, progressPercent: '60.00' },
    ];
    const { prisma, useCase } = setup({ byProgress: true, siblings });
    await expect(useCase.create(MANAGER, 'p-1', { category: 'TERMIN', nominal: 1 })).rejects.toThrow(/wajib diisi/);
    await expect(useCase.create(MANAGER, 'p-1', { category: 'TERMIN', nominal: 1, progressPercent: 60 })).rejects.toThrow(/lebih besar dari termin sebelumnya \(60.00%\)/);
    await expect(useCase.create(MANAGER, 'p-1', { category: 'TERMIN', nominal: 1, progressPercent: 101 })).rejects.toThrow(/0–100/);
    await useCase.create(MANAGER, 'p-1', { category: 'TERMIN', nominal: 1, progressPercent: 100 });
    expect(prisma.costTermin.create.mock.calls[0]![0].data.progressPercent).toBe(100);
    await expect(useCase.create(MANAGER, 'p-1', { category: 'ADENDUM', nominal: 1, progressPercent: 10 })).rejects.toThrow(/hanya untuk termin/);

    // Ubah termin pertama: harus tetap di antara 0 dan termin berikutnya.
    prisma.costTermin.findFirst.mockResolvedValue({ id: 't1', category: 'TERMIN' });
    await expect(useCase.update(MANAGER, 'p-1', 't1', { progressPercent: 70 })).rejects.toThrow(/lebih kecil dari termin sesudahnya \(60.00%\)/);
    await useCase.update(MANAGER, 'p-1', 't1', { progressPercent: 40, nominal: 5 });
    expect(prisma.costTermin.update).toHaveBeenCalledWith({ where: { id: 't1' }, data: { nominal: 5, progressPercent: 40 } });
  });

  it('replaces allocations of one termin within the remaining volume of leaf items', async () => {
    const { prisma, useCase } = setup({
      wbsRows: [{ id: 'g', description: 'Galian', volume: '10.000', _count: { children: 0 }, allocations: [{ volume: '6.000' }] }],
    });
    await useCase.setAllocations(MANAGER, 'p-1', 't-x', [{ wbsItemId: 'g', volume: 4 }]);
    expect(prisma.costWbsItem.findMany.mock.calls[0]![0].where).toEqual({ id: { in: ['g'] }, projectId: 'p-1' });
    expect(prisma.costWbsItem.findMany.mock.calls[0]![0].select.allocations).toEqual({ where: { terminId: { not: 't-x' } }, select: { volume: true } });
    expect(prisma.costTerminAllocation.deleteMany).toHaveBeenCalledWith({ where: { terminId: 't-x' } });
    expect(prisma.costTerminAllocation.createMany).toHaveBeenCalledWith({ data: [{ terminId: 't-x', wbsItemId: 'g', volume: 4 }] });

    await expect(useCase.setAllocations(MANAGER, 'p-1', 't-x', [{ wbsItemId: 'g', volume: 4.001 }])).rejects.toThrow(/melebihi sisa 4.000/);
  });

  it('rejects allocations to parents, other projects, or the same item twice', async () => {
    const parent = setup({ wbsRows: [{ id: 'r', description: 'Induk', volume: '0', _count: { children: 2 }, allocations: [] }] });
    await expect(parent.useCase.setAllocations(MANAGER, 'p-1', 't-x', [{ wbsItemId: 'r', volume: 1 }])).rejects.toThrow(/bukan pekerjaan paling bawah/);
    const missing = setup({ wbsRows: [] });
    await expect(missing.useCase.setAllocations(MANAGER, 'p-1', 't-x', [{ wbsItemId: 'other', volume: 1 }])).rejects.toThrow(/pekerjaan WBS proyek ini/);
    await expect(
      missing.useCase.setAllocations(MANAGER, 'p-1', 't-x', [{ wbsItemId: 'g', volume: 1 }, { wbsItemId: 'g', volume: 2 }])
    ).rejects.toThrow(/tidak boleh ganda/);
    expect(missing.prisma.costTerminAllocation.deleteMany).not.toHaveBeenCalled();
  });

  it('clears allocations with an empty list and deletes termins', async () => {
    const { prisma, useCase } = setup();
    await useCase.setAllocations(MANAGER, 'p-1', 't-x', []);
    expect(prisma.costTerminAllocation.deleteMany).toHaveBeenCalledWith({ where: { terminId: 't-x' } });
    expect(prisma.costTerminAllocation.createMany).not.toHaveBeenCalled();
    await useCase.remove(MANAGER, 'p-1', 't-x');
    expect(prisma.costTermin.delete).toHaveBeenCalledWith({ where: { id: 't-x' } });
  });

  it('protects termins that already received cost in', async () => {
    const { prisma, useCase } = setup();
    prisma.costInAllocation.count.mockResolvedValue(1);
    await expect(useCase.remove(MANAGER, 'p-1', 't-x')).rejects.toThrow('Conflict: termin sudah menerima pemasukan');
    expect(prisma.costTermin.delete).not.toHaveBeenCalled();
    prisma.costInAllocation.aggregate.mockResolvedValue({ _sum: { amount: '250000.00' } });
    await expect(useCase.update(MANAGER, 'p-1', 't-x', { nominal: 249999.99 })).rejects.toThrow('Conflict: nominal tidak boleh kurang dari pemasukan yang sudah diterima (250000.00)');
    await useCase.update(MANAGER, 'p-1', 't-x', { nominal: 250000 });
    expect(prisma.costTermin.update).toHaveBeenCalledTimes(1);
  });

  it('adds received amount and payment status to termins', async () => {
    const { useCase } = setup({ termins: [{ ...termin('t1', 'TERMIN', 1, '400000.00'), costInAllocations: [{ amount: '150000.00' }] }, termin('t2', 'TERMIN', 2, '100000.00')] });
    const result = await useCase.overview(MANAGER, 'p-1');
    expect(result.termins.map((row) => [row.received, row.status])).toEqual([
      ['150000.00', 'PARTIAL'],
      ['0.00', 'UNPAID'],
    ]);
  });
});

describe('cost termin validation', () => {
  it('reads termin and allocation bodies', async () => {
    const { validateCostTerminInput, validateCostTerminUpdate, validateTerminAllocations } = await import('../src/presentation/validation/costTermin.js');
    expect(validateCostTerminInput({ category: 'TERMIN', description: ' DP ', nominal: 1500000.5, progressPercent: 30.25 })).toEqual({
      category: 'TERMIN', description: 'DP', nominal: 1500000.5, progressPercent: 30.25,
    });
    expect(validateCostTerminUpdate({ description: '', progressPercent: null })).toEqual({ description: null, progressPercent: null });
    expect(validateTerminAllocations({ allocations: [{ wbsItemId: 'w-1', volume: 2.125 }] })).toEqual([{ wbsItemId: 'w-1', volume: 2.125 }]);
    expect(validateTerminAllocations({ allocations: [] })).toEqual([]);
  });

  it('rejects bad bodies', async () => {
    const { validateCostTerminInput, validateCostTerminUpdate, validateTerminAllocations } = await import('../src/presentation/validation/costTermin.js');
    expect(() => validateCostTerminInput({ nominal: 1 })).toThrow(/category is required/);
    expect(() => validateCostTerminInput({ category: 'BONUS', nominal: 1 })).toThrow(/category must be one of/);
    expect(() => validateCostTerminInput({ category: 'TERMIN' })).toThrow(/nominal is required/);
    expect(() => validateCostTerminInput({ category: 'TERMIN', nominal: -1 })).toThrow(/at least 0/);
    expect(() => validateCostTerminInput({ category: 'TERMIN', nominal: 1.005 })).toThrow(/maksimal 2 angka/);
    expect(() => validateCostTerminInput({ category: 'TERMIN', nominal: 1, progressPercent: 100.5 })).toThrow(/at most 100/);
    expect(() => validateCostTerminUpdate({ category: 'ADENDUM' })).toThrow(/Unsupported field/);
    expect(() => validateCostTerminInput({ category: 'TERMIN', nominal: 1, projectId: 'p-2' })).toThrow(/Unsupported field/);
    expect(() => validateTerminAllocations({ allocations: [{ wbsItemId: 'w', volume: 0 }] })).toThrow(/lebih dari 0/);
    expect(() => validateTerminAllocations({ allocations: [{ wbsItemId: 'w', volume: 1.0001 }] })).toThrow(/maksimal 3 angka/);
    expect(() => validateTerminAllocations({ allocations: [{ wbsItemId: 'w', volume: 1 }, { wbsItemId: 'w', volume: 2 }] })).toThrow(/ganda/);
    expect(() => validateTerminAllocations({})).toThrow(/allocations is required/);
  });
});
