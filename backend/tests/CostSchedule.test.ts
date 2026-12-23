import { jest } from '@jest/globals';
import { Prisma } from '@prisma/client';
import { validateCostSchedule } from '../src/presentation/validation/costSchedule.js';
import { CostScheduleUseCase } from '../src/usecases/cost/CostScheduleUseCase.js';
import type { CostWbsActor } from '../src/usecases/cost/CostWbsUseCase.js';
import { mondayOf, plannedPercentAt, projectPlan, scheduleStatus, scheduleWeeks, weekStartOf } from '../src/usecases/cost/costSchedule.js';

type Mock = jest.Mock<(...args: any[]) => any>;
const fn = (value?: unknown): Mock => jest.fn<(...args: any[]) => any>().mockResolvedValue(value);
const D = (value: number) => new Prisma.Decimal(value);

const PM: CostWbsActor = { tenantId: 't-1', userId: 'u-pm', seeAll: true, canManage: true };
const MANDOR: CostWbsActor = { tenantId: 't-1', userId: 'u-md', seeAll: false, canManage: false };
// Rabu 14 Jan – Selasa 10 Feb 2026 → 5 minggu; minggu pertama dan terakhir terpotong.
const START = new Date('2026-01-14T00:00:00Z');
const END = new Date('2026-02-10T00:00:00Z');

const wbsItem = (id: string, parentId: string | null, volume: string, unitCost?: string) => ({
  id, parentId, description: `Pekerjaan ${id}`, volume, unit: 'm3', sortOrder: 0, createdAt: START,
  costs: unitCost ? [{ categoryId: 'c-1', unitCost, category: { costType: 'PER_ITEM' } }] : [],
});
// g bernilai 500.000, u bernilai 1.500.000 → bobot 25% : 75%.
const ITEMS = [wbsItem('root', null, '0'), wbsItem('g', 'root', '10', '50000'), wbsItem('u', 'root', '2', '750000')];
const row = (wbsItemId: string, weekStart: string, percent: string) => ({ wbsItemId, weekStart: new Date(`${weekStart}T00:00:00Z`), percent });

function setup(over: { project?: unknown; rows?: unknown[]; months?: unknown[]; found?: unknown[] } = {}) {
  const prisma: any = {
    costProject: { findFirst: fn('project' in over ? over.project : { id: 'p-1', name: 'Gudang', budget: '0', startDate: START, endDate: END }) },
    costProjectCategory: { findMany: fn([]) },
    costWbsItem: {
      findMany: jest.fn(async (args: any) =>
        args.where.id ? over.found ?? args.where.id.in.map((id: string) => ({ id, description: id, _count: { children: 0 } })) : ITEMS
      ),
    },
    costScheduleWeek: { findMany: fn(over.rows ?? []), deleteMany: fn({}), createMany: fn({}) },
    costScheduleMonth: { findMany: fn(over.months ?? []), deleteMany: fn({}), createMany: fn({}) },
    costProgressReport: { groupBy: fn([{ wbsItemId: 'g', _sum: { volume: '10' } }]) },
  };
  prisma.$transaction = jest.fn(async (callback: any) => callback(prisma));
  return { prisma, useCase: new CostScheduleUseCase(prisma as never, () => new Date('2026-01-28T05:00:00Z')) };
}

describe('schedule math', () => {
  it('builds calendar weeks split at month boundaries and clipped to the project dates', () => {
    expect(mondayOf('2026-01-18')).toBe('2026-01-12');
    // Senin 29 Des 2025, tapi minggu dipotong di tanggal 1.
    expect(weekStartOf('2026-01-03')).toBe('2026-01-01');
    expect(weekStartOf('2026-01-15')).toBe('2026-01-12');
    expect(scheduleWeeks('2026-01-14', '2026-02-10')).toEqual([
      { weekStart: '2026-01-12', index: 3, start: '2026-01-14', end: '2026-01-18', month: '2026-01' },
      { weekStart: '2026-01-19', index: 4, start: '2026-01-19', end: '2026-01-25', month: '2026-01' },
      { weekStart: '2026-01-26', index: 5, start: '2026-01-26', end: '2026-01-31', month: '2026-01' },
      // 1 Feb 2026 hari Minggu: minggu ke-1 hanya satu hari.
      { weekStart: '2026-02-01', index: 1, start: '2026-02-01', end: '2026-02-01', month: '2026-02' },
      { weekStart: '2026-02-02', index: 2, start: '2026-02-02', end: '2026-02-08', month: '2026-02' },
      { weekStart: '2026-02-09', index: 3, start: '2026-02-09', end: '2026-02-10', month: '2026-02' },
    ]);
    expect(scheduleWeeks('2026-01-01', '2026-01-04')).toEqual([{ weekStart: '2026-01-01', index: 1, start: '2026-01-01', end: '2026-01-04', month: '2026-01' }]);
    // Desember 2026 punya 5 minggu, minggu ke-5 hanya 28–31 Des.
    expect(scheduleWeeks('2026-12-01', '2026-12-31').map((week) => [week.index, week.start, week.end])).toEqual([
      [1, '2026-12-01', '2026-12-06'], [2, '2026-12-07', '2026-12-13'], [3, '2026-12-14', '2026-12-20'], [4, '2026-12-21', '2026-12-27'], [5, '2026-12-28', '2026-12-31'],
    ]);
  });

  it('prorates the running week by its clipped days', () => {
    const weeks = new Map(scheduleWeeks('2026-01-14', '2026-02-10').map((week) => [week.weekStart, week]));
    const plan = [{ weekStart: '2026-01-12', percent: 40 }, { weekStart: '2026-01-19', percent: 60 }];
    expect(plannedPercentAt(plan, weeks, '2026-01-13').toNumber()).toBe(0);
    expect(plannedPercentAt(plan, weeks, '2026-01-14').toNumber()).toBe(8);
    expect(plannedPercentAt(plan, weeks, '2026-01-18').toNumber()).toBe(40);
    expect(plannedPercentAt(plan, weeks, '2026-01-25').toNumber()).toBe(100);
  });

  it('uses the schedule only when every item with volume is fully planned', () => {
    const leaves = [{ id: 'g', volume: '10', total: '500000' }, { id: 'u', volume: '2', total: '1500000' }, { id: 'z', volume: '0', total: '0' }];
    const project = { startDate: START, endDate: END };
    const g = [{ weekStart: '2026-01-12', percent: 100 }];
    const partial = projectPlan(project, leaves, new Map([['g', g], ['u', [{ weekStart: '2026-01-19', percent: 50 }]]]));
    expect([partial.source, partial.itemCount, partial.incompleteCount]).toEqual(['IDEAL', 2, 1]);
    const full = projectPlan(project, leaves, new Map([['g', g], ['u', [{ weekStart: '2026-02-02', percent: 100 }]]]));
    expect(full.source).toBe('SCHEDULE');
    expect(full.plannedAt('2026-01-25').toNumber()).toBe(25);
    expect(full.plannedAt('2026-02-10').toNumber()).toBe(100);
    expect(projectPlan(project, [], new Map()).source).toBe('IDEAL');
    // u hanya punya target Feb 100%: lengkap, dan disebar per hari di minggu-minggu Februari (1–10 Feb, 10 hari).
    const target = projectPlan(project, leaves, new Map([['g', g]]), new Map([['u', [{ month: '2026-02', percent: 100 }]]]));
    expect([target.source, target.incompleteCount]).toEqual(['SCHEDULE', 0]);
    expect(target.plannedAt('2026-01-31').toNumber()).toBe(25);
    // 25% + 75% × 100% × 5/10 hari.
    expect(target.plannedAt('2026-02-05').toNumber()).toBe(62.5);
    expect(target.plannedAt('2026-02-10').toNumber()).toBe(100);
  });

  it('allows a 5 point lag before marking the project late', () => {
    expect(scheduleStatus(D(45), D(50))).toBe('ON_TRACK');
    expect(scheduleStatus(D(44.99), D(50))).toBe('LATE');
    expect(scheduleStatus(D(100), D(100))).toBe('FINISHED');
  });
});

describe('CostScheduleUseCase', () => {
  it('returns weeks, the WBS tree with plans per leaf, and planned vs actual', async () => {
    const { useCase } = setup({ rows: [row('g', '2026-01-12', '100.00'), row('u', '2026-01-19', '60.00'), row('u', '2026-02-02', '40.00')] });
    const result = await useCase.overview(PM, 'p-1');
    expect(result.project).toEqual({ id: 'p-1', name: 'Gudang', startDate: '2026-01-14', endDate: '2026-02-10' });
    expect(result.weeks).toHaveLength(6);
    expect(result.items.map((item) => [item.code, item.isLeaf, item.weeks])).toEqual([
      ['1', false, []],
      ['1.1', true, [{ weekStart: '2026-01-12', percent: 100 }]],
      ['1.2', true, [{ weekStart: '2026-01-19', percent: 60 }, { weekStart: '2026-02-02', percent: 40 }]],
    ]);
    // Rencana 28 Jan: 25% (g selesai) + 60% × 75% = 70%; aktual baru g = 25%.
    expect(result.summary).toEqual({ progress: '25.00', plannedToday: '70.00', planSource: 'SCHEDULE', status: 'LATE', itemCount: 2, incompleteCount: 0 });
  });

  it('replaces only the submitted items and keeps planned weeks at 0%', async () => {
    const { prisma, useCase } = setup();
    await useCase.save(PM, 'p-1', [
      { wbsItemId: 'g', weeks: [{ weekStart: '2026-01-12', percent: 100 }, { weekStart: '2026-01-19', percent: 0 }], months: [] },
      { wbsItemId: 'u', weeks: [], months: [{ month: '2026-02', percent: 40 }] },
    ]);
    expect(prisma.costScheduleWeek.deleteMany).toHaveBeenCalledWith({ where: { wbsItemId: { in: ['g', 'u'] } } });
    expect(prisma.costScheduleWeek.createMany).toHaveBeenCalledTimes(1);
    expect(prisma.costScheduleWeek.createMany.mock.calls[0]![0].data).toEqual([
      { wbsItemId: 'g', weekStart: new Date('2026-01-12T00:00:00Z'), percent: 100, updatedById: 'u-pm' },
      { wbsItemId: 'g', weekStart: new Date('2026-01-19T00:00:00Z'), percent: 0, updatedById: 'u-pm' },
    ]);
    expect(prisma.costScheduleMonth.deleteMany).toHaveBeenCalledWith({ where: { wbsItemId: { in: ['g', 'u'] } } });
    expect(prisma.costScheduleMonth.createMany.mock.calls[0]![0].data).toEqual([
      { wbsItemId: 'u', month: new Date('2026-02-01T00:00:00Z'), percent: 40, updatedById: 'u-pm' },
    ]);
  });

  it('caps the weekly breakdown at the month target and counts targets in the total', async () => {
    const { prisma, useCase } = setup();
    // Januari target 30%: mingguan 20% + 15% = 35% ditolak.
    const over = [{ weekStart: '2026-01-12', percent: 20 }, { weekStart: '2026-01-19', percent: 15 }];
    await expect(useCase.save(PM, 'p-1', [{ wbsItemId: 'g', weeks: over, months: [{ month: '2026-01', percent: 30 }] }])).rejects.toThrow(/melebihi target 30%/);
    // Target 0 = bulan ditandai tanpa batas.
    await useCase.save(PM, 'p-1', [{ wbsItemId: 'g', weeks: over, months: [{ month: '2026-01', percent: 0 }] }]);
    // Target Jan 70% (mingguan baru 20%) + mingguan Feb 40% = 110%.
    const months = [{ month: '2026-01', percent: 70 }];
    await expect(useCase.save(PM, 'p-1', [{ wbsItemId: 'g', weeks: [over[0]!, { weekStart: '2026-02-02', percent: 40 }], months }])).rejects.toThrow(/total .* 110%/);
    await expect(useCase.save(PM, 'p-1', [{ wbsItemId: 'g', weeks: [], months: [{ month: '2026-03', percent: 10 }] }])).rejects.toThrow(/bulan 2026-03 di luar/);
    expect(prisma.costScheduleMonth.createMany).toHaveBeenCalledTimes(1);
  });

  it('rejects foreign items, parents, weeks outside the project, and totals above 100%', async () => {
    const week = { weekStart: '2026-01-12', percent: 50 };
    const missing = setup({ found: [] });
    await expect(missing.useCase.save(PM, 'p-1', [{ wbsItemId: 'x', weeks: [week], months: [] }])).rejects.toThrow(/Invalid wbsItemId/);
    const parent = setup({ found: [{ id: 'root', description: 'Struktur', _count: { children: 2 } }] });
    await expect(parent.useCase.save(PM, 'p-1', [{ wbsItemId: 'root', weeks: [week], months: [] }])).rejects.toThrow(/punya sub-pekerjaan/);
    const { prisma, useCase } = setup();
    // Selasa, dan Senin setelah proyek selesai.
    for (const weekStart of ['2026-01-13', '2026-02-16']) {
      await expect(useCase.save(PM, 'p-1', [{ wbsItemId: 'g', weeks: [{ weekStart, percent: 10 }], months: [] }])).rejects.toThrow(/di luar tanggal proyek/);
    }
    await expect(useCase.save(PM, 'p-1', [{ wbsItemId: 'g', weeks: [week, { weekStart: '2026-01-19', percent: 50.01 }], months: [] }])).rejects.toThrow(/maksimal 100%/);
    for (const mock of [missing.prisma, parent.prisma, prisma]) expect(mock.costScheduleWeek.deleteMany).not.toHaveBeenCalled();
  });

  it('scopes to the company and membership, and requires the manage permission', async () => {
    const { prisma, useCase } = setup();
    await useCase.overview(MANDOR, 'p-1');
    expect(prisma.costProject.findFirst.mock.calls[0]![0].where).toEqual({ id: 'p-1', tenantId: 't-1', members: { some: { userId: 'u-md' } } });
    await expect(useCase.save(MANDOR, 'p-1', [])).rejects.toThrow(/Unauthorized/);
    const hidden = setup({ project: null });
    await expect(hidden.useCase.overview(PM, 'p-9')).rejects.toThrow(/Proyek not found/);
    await expect(hidden.useCase.save(PM, 'p-9', [])).rejects.toThrow(/Proyek not found/);
  });
});

describe('validateCostSchedule', () => {
  const body = (weeks: unknown[], extra: unknown[] = []) => ({ items: [{ wbsItemId: 'g', weeks }, ...extra] });
  it('accepts two decimals and empty schedules', () => {
    expect(validateCostSchedule(body([{ weekStart: '2026-01-12', percent: 33.33 }]))).toEqual([{ wbsItemId: 'g', weeks: [{ weekStart: '2026-01-12', percent: 33.33 }], months: [] }]);
    expect(validateCostSchedule(body([]))).toEqual([{ wbsItemId: 'g', weeks: [], months: [] }]);
    const withMonths = { items: [{ wbsItemId: 'g', weeks: [], months: [{ month: '2026-01', percent: 20.5 }] }] };
    expect(validateCostSchedule(withMonths)).toEqual([{ wbsItemId: 'g', weeks: [], months: [{ month: '2026-01', percent: 20.5 }] }]);
  });
  it('rejects bad dates, percentages, and duplicates', () => {
    const week = { weekStart: '2026-01-12', percent: 10 };
    expect(() => validateCostSchedule({})).toThrow(/items/);
    expect(() => validateCostSchedule(body([{ ...week, weekStart: '2026-02-30' }]))).toThrow(/YYYY-MM-DD/);
    expect(() => validateCostSchedule(body([{ ...week, percent: 101 }]))).toThrow(/percent/);
    expect(() => validateCostSchedule(body([{ ...week, percent: 1.234 }]))).toThrow(/2 angka/);
    expect(() => validateCostSchedule(body([week, week]))).toThrow(/minggu tidak boleh ganda/);
    expect(() => validateCostSchedule(body([week], [{ wbsItemId: 'g', weeks: [] }]))).toThrow(/pekerjaan tidak boleh ganda/);
    const months = (list: unknown[]) => ({ items: [{ wbsItemId: 'g', weeks: [], months: list }] });
    expect(() => validateCostSchedule(months([{ month: '2026-13', percent: 10 }]))).toThrow(/YYYY-MM/);
    expect(() => validateCostSchedule(months([{ month: '2026-01', percent: 10 }, { month: '2026-01', percent: 5 }]))).toThrow(/bulan tidak boleh ganda/);
  });
});
