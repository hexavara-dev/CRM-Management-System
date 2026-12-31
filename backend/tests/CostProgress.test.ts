import { jest } from '@jest/globals';
import { Prisma } from '@prisma/client';
import { CostProgressUseCase, idealCurve, projectProgress, type CostProgressActor } from '../src/usecases/cost/CostProgressUseCase.js';

type Mock = jest.Mock<(...args: any[]) => any>;
const fn = (value?: unknown): Mock => jest.fn<(...args: any[]) => any>().mockResolvedValue(value);

const PM: CostProgressActor = { tenantId: 't-1', userId: 'u-pm', seeAll: true, canCreate: true };
const MANDOR: CostProgressActor = { tenantId: 't-1', userId: 'u-md', seeAll: false, canCreate: true };
const VIEWER: CostProgressActor = { tenantId: 't-1', userId: 'u-v', seeAll: false, canCreate: false };
const T0 = new Date('2026-01-01T00:00:00Z');
const NOW = new Date('2026-07-02T05:00:00Z'); // tepat di tengah jadwal → rencana ideal 50%
const PHOTO = { originalname: 'foto galian.jpg', mimetype: 'image/jpeg', buffer: Buffer.from('x') };
const INPUT = { wbsItemId: 'g', reportDate: new Date('2026-06-01T00:00:00Z'), volume: 2, description: 'Galian sisi utara' };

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
// Galian 10 m3 × 50.000 = 500.000; Urugan 2 m3 × 750.000 = 1.500.000.
const ITEMS = [wbsItem('root', null, '0'), wbsItem('g', 'root', '10', '50000'), wbsItem('u', 'root', '2', '750000')];
const REPORTS = [
  { wbsItemId: 'g', reportDate: new Date('2026-02-01T00:00:00Z'), volume: '5.000' },
  { wbsItemId: 'u', reportDate: new Date('2026-03-01T00:00:00Z'), volume: '2.000' },
];

function setup(over: { project?: unknown; reports?: unknown[]; termins?: unknown[]; leaf?: unknown; reported?: string | null; reportRow?: unknown; schedule?: unknown[] } = {}) {
  const project =
    'project' in over ? over.project : { id: 'p-1', name: 'Gudang', budget: '2000000.00', startDate: T0, endDate: new Date('2026-12-31T00:00:00Z'), isTerminByProgress: true };
  const storage = {
    upload: fn({}),
    getPublicUrl: jest.fn((path: string) => ({ publicUrl: `/uploads/${path}` })),
    getFilePathFromPublicUrl: jest.fn((url: string) => url.replace('/uploads/', '')),
    remove: fn({}),
  };
  const prisma: any = {
    costProject: { findFirst: fn(project), update: fn({}) },
    costProjectCategory: { findMany: fn([{ category: { id: 'c-1', name: 'Material', costType: 'PER_ITEM', isActive: true } }]) },
    costWbsItem: {
      findMany: fn(ITEMS),
      findFirst: fn('leaf' in over ? over.leaf : { id: 'g', description: 'Galian', volume: '10.000', _count: { children: 0 } }),
    },
    costTermin: { findMany: fn(over.termins ?? []) },
    costScheduleWeek: { findMany: fn(over.schedule ?? []) },
    costScheduleMonth: { findMany: fn([]) },
    costProgressReport: {
      findMany: fn(over.reports ?? REPORTS),
      aggregate: fn({ _sum: { volume: 'reported' in over ? over.reported : '5.000' } }),
      groupBy: fn([{ wbsItemId: 'g', _sum: { volume: '7.000' } }]),
      create: fn({}),
      findFirst: fn('reportRow' in over ? over.reportRow : { id: 'r-1', reportedById: 'u-md', photos: [{ fileUrl: '/uploads/t-1/cost/p-1/progress/a.jpg' }] }),
      delete: fn({}),
    },
  };
  prisma.$transaction = jest.fn(async (callback: any) => callback(prisma));
  return { prisma, storage, useCase: new CostProgressUseCase(prisma as never, storage as never, () => NOW) };
}

describe('progress math', () => {
  it('weights item progress by RAB value and caps it at 100%', () => {
    const leaves = [
      { id: 'g', volume: '10', total: '500000' },
      { id: 'u', volume: '2', total: '1500000' },
      { id: 'z', volume: '0', total: '0' },
    ];
    const done = new Map([
      ['g', new Prisma.Decimal(5)],
      ['u', new Prisma.Decimal(3)],
    ]);
    expect(projectProgress(leaves, done).toFixed(2)).toBe('87.50');
  });

  it('falls back to an equal weight without RAB', () => {
    const leaves = [
      { id: 'a', volume: '4', total: '0' },
      { id: 'b', volume: '1', total: '0' },
    ];
    expect(projectProgress(leaves, new Map([['a', new Prisma.Decimal(1)]])).toFixed(2)).toBe('12.50');
    expect(projectProgress([], new Map()).toFixed(2)).toBe('0.00');
  });

  it('draws an ideal S-curve from 0 to 100', () => {
    expect([idealCurve(-1), idealCurve(0), idealCurve(0.25), idealCurve(0.5), idealCurve(0.75), idealCurve(2)]).toEqual([0, 0, 12.5, 50, 87.5, 100]);
  });
});

describe('CostProgressUseCase', () => {
  it('summarises progress per item, per termin and against the ideal plan', async () => {
    const { useCase } = setup({
      termins: [
        { id: 't1', category: 'TERMIN', progressPercent: '30.00', allocations: [{ wbsItemId: 'g', volume: '4.000' }] },
        { id: 't2', category: 'TERMIN', progressPercent: '90.00', allocations: [{ wbsItemId: 'g', volume: '6.000' }, { wbsItemId: 'u', volume: '2.000' }] },
      ],
    });
    const result = await useCase.overview(PM, 'p-1');
    expect(result.summary).toEqual({
      progress: '87.50',
      plannedToday: '50.00',
      deviation: '37.50',
      status: 'ON_TRACK',
      planSource: 'IDEAL',
      plannableCount: 2,
      incompleteCount: 2,
      lastReportDate: '2026-03-01',
      reportCount: 2,
      itemCount: 2,
      completedItems: 1,
    });
    expect(result.items.map((item) => [item.code, item.done, item.remaining, item.percent])).toEqual([
      ['1.1', '5.000', '5.000', '50.00'],
      ['1.2', '2.000', '0.000', '100.00'],
    ]);
    expect(result.termins.map((row) => [row.label, row.plannedValue, row.doneValue, row.percent, row.readyToBill])).toEqual([
      ['Termin 1', '200000.00', '200000.00', '100.00', true],
      ['Termin 2', '1800000.00', '1550000.00', '86.11', false],
    ]);
  });

  it('builds weekly curve points with actual values only up to today', async () => {
    const { useCase } = setup();
    const { curve, curveMonthly } = await useCase.overview(PM, 'p-1');
    expect(curveMonthly.map((point) => point.date)).toEqual(['2026-01-01', '2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31', '2026-06-30', '2026-07-31', '2026-08-31', '2026-09-30', '2026-10-31', '2026-11-30', '2026-12-31']);
    expect(curveMonthly.find((point) => point.date === '2026-03-31')?.actual).toBe(87.5);
    expect(curve[0]).toEqual({ date: '2026-01-01', planned: 0, actual: 0 });
    expect(curve.at(-1)).toEqual({ date: '2026-12-31', planned: 100, actual: null });
    expect(curve.find((point) => point.date === '2026-02-05')?.actual).toBe(12.5);
    expect(curve.find((point) => point.date === '2026-03-05')?.actual).toBe(87.5);
    expect(new Set(curve.slice(0, -1).map((point, index) => (index ? new Date(point.date).getTime() - new Date(curve[index - 1]!.date).getTime() : 0))).size).toBeLessThanOrEqual(2);
  });

  it('plans from the schedule once every item is fully scheduled', async () => {
    const week = (wbsItemId: string, weekStart: string, percent: string) => ({ wbsItemId, weekStart: new Date(`${weekStart}T00:00:00Z`), percent });
    // Hari ini Kamis 2 Jul: 2 dari 5 hari minggu ke-1 Juli (1–5 Jul) sudah berjalan.
    const { prisma, useCase } = setup({ schedule: [week('g', '2026-01-05', '100.00'), week('u', '2026-07-01', '70.00'), week('u', '2026-12-21', '30.00')] });
    const { summary, curve } = await useCase.overview(PM, 'p-1');
    expect(prisma.costScheduleWeek.findMany.mock.calls[0][0].where).toEqual({ wbsItem: { projectId: 'p-1' } });
    // 25% (g) + 75% × 70% × 2/5 = 46%.
    expect(summary).toMatchObject({ plannedToday: '46.00', deviation: '41.50', planSource: 'SCHEDULE', incompleteCount: 0 });
    expect(curve.find((point) => point.date === '2026-01-01')?.planned).toBe(0);
    expect(curve.find((point) => point.date === '2026-02-05')?.planned).toBe(25);
    expect(curve.at(-1)?.planned).toBe(100);
  });

  it('keeps the ideal plan while the schedule is incomplete and flags a late project', async () => {
    const { useCase } = setup({ reports: [], schedule: [{ wbsItemId: 'g', weekStart: new Date('2026-01-05T00:00:00Z'), percent: '100.00' }] });
    const { summary } = await useCase.overview(PM, 'p-1');
    expect(summary).toMatchObject({ plannedToday: '50.00', deviation: '-50.00', status: 'LATE', planSource: 'IDEAL', plannableCount: 2, incompleteCount: 1 });
  });

  it('scopes projects to members for users without cost.projects.manage', async () => {
    const { prisma, useCase } = setup();
    await useCase.overview(MANDOR, 'p-1');
    expect(prisma.costProject.findFirst.mock.calls[0][0].where).toEqual({ id: 'p-1', tenantId: 't-1', members: { some: { userId: 'u-md' } } });
  });

  it('returns not found for another company or a non-member project', async () => {
    const { storage, useCase } = setup({ project: null });
    await expect(useCase.overview(PM, 'p-x')).rejects.toThrow('not found');
    await expect(useCase.create(PM, 'p-x', INPUT, [PHOTO])).rejects.toThrow('not found');
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('records a report with photos and saves the recalculated project progress', async () => {
    const { prisma, storage, useCase } = setup();
    await useCase.create(MANDOR, 'p-1', INPUT, [PHOTO, { ...PHOTO, originalname: 'b.png', mimetype: 'image/png' }]);
    expect(storage.upload.mock.calls.map((call: any) => call[0])).toEqual([
      expect.stringMatching(/^t-1\/cost\/p-1\/progress\/\d+_0_foto_galian\.jpg$/),
      expect.stringMatching(/^t-1\/cost\/p-1\/progress\/\d+_1_b\.png$/),
    ]);
    const data = prisma.costProgressReport.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ projectId: 'p-1', wbsItemId: 'g', volume: 2, reportedById: 'u-md' });
    expect(data.photos.create.map((photo: any) => [photo.fileName, photo.sortOrder])).toEqual([
      ['foto galian.jpg', 0],
      ['b.png', 1],
    ]);
    // groupBy: Galian 7 dari 10 → 70% × bobot 500.000 dari 2.000.000 = 17,5%.
    expect(prisma.costProject.update).toHaveBeenCalledWith({ where: { id: 'p-1' }, data: { progress: new Prisma.Decimal('17.5') } });
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it.each([
    ['more than the remaining volume', { reported: '8.500' }, { volume: 2 }, 'melebihi sisa volume 1.500'],
    ['a parent WBS item', { leaf: { id: 'root', description: 'Induk', volume: '0', _count: { children: 2 } } }, {}, 'paling bawah'],
    ['a WBS item of another project', { leaf: null }, {}, 'Invalid wbsItemId'],
    ['an item without volume', { leaf: { id: 'g', description: 'Galian', volume: '0.000', _count: { children: 0 } } }, {}, 'masih 0'],
    ['a date before the project start', {}, { reportDate: new Date('2025-12-31T00:00:00Z') }, 'sebelum tanggal mulai'],
  ])('rejects %s and removes the uploaded photos', async (_name, over, input, message) => {
    const { prisma, storage, useCase } = setup(over);
    await expect(useCase.create(PM, 'p-1', { ...INPUT, ...input }, [PHOTO])).rejects.toThrow(message);
    expect(prisma.costProgressReport.create).not.toHaveBeenCalled();
    expect(storage.remove).toHaveBeenCalledTimes(1);
  });

  it('requires cost.progress.create to record or delete', async () => {
    const { storage, useCase } = setup();
    await expect(useCase.create(VIEWER, 'p-1', INPUT, [PHOTO])).rejects.toThrow('Unauthorized');
    await expect(useCase.remove(VIEWER, 'p-1', 'r-1')).rejects.toThrow('Unauthorized');
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('lets the reporter or a project manager delete a report with its photos', async () => {
    const own = setup();
    await own.useCase.remove(MANDOR, 'p-1', 'r-1');
    expect(own.prisma.costProgressReport.findFirst.mock.calls[0][0].where).toEqual({ id: 'r-1', projectId: 'p-1' });
    expect(own.prisma.costProgressReport.delete).toHaveBeenCalledWith({ where: { id: 'r-1' } });
    expect(own.prisma.costProject.update).toHaveBeenCalledTimes(1);
    expect(own.storage.remove).toHaveBeenCalledWith(['t-1/cost/p-1/progress/a.jpg']);
    const manager = setup();
    await manager.useCase.remove(PM, 'p-1', 'r-1');
    expect(manager.prisma.costProgressReport.delete).toHaveBeenCalled();
    const other = setup({ reportRow: { id: 'r-1', reportedById: 'u-other', photos: [] } });
    await expect(other.useCase.remove(MANDOR, 'p-1', 'r-1')).rejects.toThrow('Unauthorized');
    expect(other.prisma.costProgressReport.delete).not.toHaveBeenCalled();
    const missing = setup({ reportRow: null });
    await expect(missing.useCase.remove(PM, 'p-1', 'r-x')).rejects.toThrow('not found');
  });

  it('lists reports with WBS codes, photos and delete rights', async () => {
    const { prisma, useCase } = setup();
    prisma.costProgressReport.findMany.mockResolvedValue([
      {
        id: 'r-1',
        reportDate: new Date('2026-06-01T00:00:00Z'),
        volume: '2.000',
        description: 'Galian',
        createdAt: T0,
        wbsItemId: 'g',
        wbsItem: { description: 'Pekerjaan g', unit: 'm3' },
        reportedBy: { id: 'u-other', name: 'Mandor Lain' },
        photos: [{ id: 'ph-1', fileName: 'a.jpg', fileUrl: '/uploads/a.jpg', fileType: 'image/jpeg' }],
      },
    ]);
    const mine = await useCase.reports(MANDOR, 'p-1');
    expect(mine.reports[0]).toMatchObject({ reportDate: '2026-06-01', wbsItem: { code: '1.1' }, canDelete: false, photos: [{ fileName: 'a.jpg' }] });
    expect((await useCase.reports(PM, 'p-1')).reports[0]!.canDelete).toBe(true);
  });
});

describe('cost progress validation', () => {
  const NOW = new Date('2026-12-10T20:00:00Z'); // 11 Des 03:00 WIB
  const body = (over: Record<string, unknown> = {}) => ({ wbsItemId: 'w-1', reportDate: '2026-12-11', volume: '2.125', description: ' Galian utara ', ...over });
  const file = (mimetype: string) => ({ originalname: 'a', mimetype, buffer: Buffer.from('x') }) as Express.Multer.File;

  it('reads a multipart body and allows today in Jakarta', async () => {
    const { validateCostProgressInput } = await import('../src/presentation/validation/costProgress.js');
    expect(validateCostProgressInput(body(), NOW)).toEqual({ wbsItemId: 'w-1', reportDate: new Date('2026-12-11T00:00:00Z'), volume: 2.125, description: 'Galian utara' });
  });

  it.each([
    ['future date', { reportDate: '2026-12-12' }, 'masa depan'],
    ['impossible date', { reportDate: '2026-02-30' }, 'Invalid reportDate'],
    ['zero volume', { volume: '0' }, 'lebih dari 0'],
    ['negative volume', { volume: '-1' }, 'Invalid volume'],
    ['4-decimal volume', { volume: '1.0005' }, 'Invalid volume'],
    ['blank description', { description: '  ' }, 'cannot be empty'],
    ['long description', { description: 'x'.repeat(501) }, 'at most 500'],
    ['tenant id', { tenantId: 't-2' }, 'Unsupported field'],
  ])('rejects %s', async (_name, over, message) => {
    const { validateCostProgressInput } = await import('../src/presentation/validation/costProgress.js');
    expect(() => validateCostProgressInput(body(over), NOW)).toThrow(message);
  });

  it('requires 1 to 5 image photos', async () => {
    const { validateCostProgressPhotos } = await import('../src/presentation/validation/costProgress.js');
    expect(() => validateCostProgressPhotos(undefined)).toThrow('photos is required');
    expect(() => validateCostProgressPhotos([])).toThrow('photos is required');
    expect(() => validateCostProgressPhotos(Array.from({ length: 6 }, () => file('image/png')))).toThrow('maksimal 5 foto');
    expect(() => validateCostProgressPhotos([file('image/png'), file('application/pdf')])).toThrow('JPG, PNG, atau WEBP');
    expect(validateCostProgressPhotos([file('image/webp'), file('image/jpeg')]).map((photo) => photo.mimetype)).toEqual(['image/webp', 'image/jpeg']);
  });
});
