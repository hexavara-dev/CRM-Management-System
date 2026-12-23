import { jest } from '@jest/globals';
import { CostProjectUseCase, type CostProjectActor } from '../src/usecases/cost/CostProjectUseCase.js';

type Mock = jest.Mock<(...args: any[]) => any>;
const fn = (value?: unknown): Mock => jest.fn<(...args: any[]) => any>().mockResolvedValue(value);

const MANAGER: CostProjectActor = { tenantId: 't-1', userId: 'u-pm', canManage: true };
const MANDOR: CostProjectActor = { tenantId: 't-1', userId: 'u-md', canManage: false };
const START = new Date('2026-01-01');
const END = new Date('2026-06-30');

function setup(over: { owned?: unknown; duplicate?: unknown; detail?: unknown } = {}) {
  const prisma = {
    costProject: {
      findMany: fn([]),
      count: fn(0),
      groupBy: fn([]),
      // findFirst dipakai untuk: cek duplikat nama, cek milik company (select), dan detail (include).
      findFirst: jest.fn(async (args: any) => {
        if ('name' in args.where) return over.duplicate ?? null;
        if (args.include) return 'detail' in over ? over.detail : { id: args.where.id };
        return 'owned' in over ? over.owned : { id: args.where.id, startDate: START, endDate: END, budgetType: 'RAP', marginPercent: '0.00' };
      }),
      create: fn({ id: 'p-new' }),
      update: fn({}),
      delete: fn({}),
    },
    costProjectMember: { deleteMany: fn({}), createMany: fn({}) },
    costProjectCategory: { deleteMany: fn({}), createMany: fn({}), findMany: fn([]) },
    costCategory: { findMany: fn([]), count: fn(0) },
    costTermin: { createMany: fn({}) },
    costScheduleWeek: { findMany: fn([]) },
    costScheduleMonth: { findMany: fn([]) },
    costWbsItem: { count: fn(0) },
    costIn: { count: fn(0) },
    costOut: { count: fn(0), groupBy: fn([]) },
    costOutItem: { findMany: fn([]) },
    costWbsCost: { findMany: fn([]), count: fn(0) },
    user: { findMany: fn([]) },
    $transaction: jest.fn(async (arg: any): Promise<any> => (typeof arg === 'function' ? arg(prisma) : [])),
  };
  const storage = {
    upload: fn(undefined),
    remove: fn(undefined),
    getPublicUrl: jest.fn((path: string) => ({ publicUrl: `http://files/uploads/${path}` })),
  };
  return { prisma, storage, useCase: new CostProjectUseCase(prisma as never, storage as never) };
}

describe('CostProjectUseCase', () => {
  it('blocks shrinking the project dates over scheduled weeks but allows extending them', async () => {
    const { prisma, useCase } = setup();
    prisma.costScheduleWeek.findMany.mockResolvedValue([{ wbsItemId: 'w-1' }, { wbsItemId: 'w-2' }]);
    await expect(useCase.update(MANAGER, 'p-1', { startDate: new Date('2026-01-15') })).rejects.toThrow(/Conflict: 2 pekerjaan/);
    // 15 Jan 2026 = Kamis; minggu yang dimulai Senin 12 Jan masih termasuk proyek.
    expect(prisma.costScheduleWeek.findMany.mock.calls[0]![0].where).toEqual({
      wbsItem: { projectId: 'p-1' },
      OR: [{ weekStart: { lt: new Date('2026-01-12T00:00:00Z') } }, { weekStart: { gt: END } }],
    });
    expect(prisma.costProject.update).not.toHaveBeenCalled();
    await useCase.update(MANAGER, 'p-1', { endDate: new Date('2026-12-31') });
    expect(prisma.costProject.update).toHaveBeenCalledTimes(1);
  });

  it('lists every company project for managers with search, status, pagination and a summary', async () => {
    const { prisma, useCase } = setup();
    prisma.costProject.count.mockResolvedValue(21);
    prisma.costProject.groupBy.mockResolvedValue([
      { status: 'ONGOING', _count: { _all: 3 }, _sum: { budget: '1500000.50' } },
      { status: 'FINISH', _count: { _all: 1 }, _sum: { budget: null } },
    ]);
    prisma.costOut.groupBy.mockResolvedValue([
      { status: 'APPROVED', _sum: { totalAmount: '700000.00' } },
      { status: 'PENDING', _sum: { totalAmount: '200000.00' } },
      { status: 'IN_REVIEW', _sum: { totalAmount: '50000.00' } },
      { status: 'REJECTED', _sum: { totalAmount: '999000.00' } },
    ]);
    const result = await useCase.list(MANAGER, { page: 2, limit: 10, search: ' gudang ', status: 'ONGOING' });
    const args = prisma.costProject.findMany.mock.calls[0]![0];
    expect(args.where).toEqual({
      tenantId: 't-1',
      status: 'ONGOING',
      OR: [{ name: { contains: 'gudang' } }, { location: { contains: 'gudang' } }],
    });
    expect([args.skip, args.take]).toEqual([10, 10]);
    expect(prisma.costProject.groupBy.mock.calls[0]![0].where).toEqual({ tenantId: 't-1' });
    expect(result.meta).toEqual({ total: 21, page: 2, limit: 10, totalPages: 3 });
    expect(result.summary).toEqual({
      totalProjects: 4,
      totalBudget: 1500000.5,
      totalRealization: 700000,
      totalRequest: 250000,
      byStatus: { ONGOING: 3, FINISH: 1 },
    });
    expect(prisma.costOut.groupBy.mock.calls[0]![0].where).toEqual({ project: { tenantId: 't-1' } });
  });

  it('limits mandor to projects they are a member of', async () => {
    const { prisma, useCase } = setup();
    await useCase.list(MANDOR, { page: 1, limit: 10 });
    const memberScope = { tenantId: 't-1', members: { some: { userId: 'u-md' } } };
    expect(prisma.costProject.findMany.mock.calls[0]![0].where).toEqual(memberScope);
    expect(prisma.costProject.groupBy.mock.calls[0]![0].where).toEqual(memberScope);
    expect(prisma.costOut.groupBy.mock.calls[0]![0].where).toEqual({ project: memberScope });
    await useCase.detail(MANDOR, 'p-1');
    expect(prisma.costProject.findFirst.mock.calls[0]![0].where).toEqual({ id: 'p-1', ...memberScope });
  });

  it('treats hidden or other-company projects as missing', async () => {
    const { prisma, useCase } = setup({ owned: null, detail: null });
    await expect(useCase.detail(MANDOR, 'p-9')).rejects.toThrow(/Proyek not found/);
    await expect(useCase.update(MANAGER, 'p-9', { name: 'X' })).rejects.toThrow(/Proyek not found/);
    await expect(useCase.remove(MANAGER, 'p-9')).rejects.toThrow(/Proyek not found/);
    await expect(useCase.setMembers(MANAGER, 'p-9', [])).rejects.toThrow(/Proyek not found/);
    expect(prisma.costProject.findFirst.mock.calls[1]![0].where).toEqual({ id: 'p-9', tenantId: 't-1' });
    expect(prisma.costProject.update).not.toHaveBeenCalled();
    expect(prisma.costProject.delete).not.toHaveBeenCalled();
  });

  it('only lets managers change projects', async () => {
    const { prisma, useCase } = setup();
    await expect(useCase.create(MANDOR, { name: 'A', startDate: START, endDate: END })).rejects.toThrow(/Unauthorized/);
    await expect(useCase.update(MANDOR, 'p-1', { name: 'A' })).rejects.toThrow(/Unauthorized/);
    await expect(useCase.remove(MANDOR, 'p-1')).rejects.toThrow(/Unauthorized/);
    await expect(useCase.setCategories(MANDOR, 'p-1', [])).rejects.toThrow(/Unauthorized/);
    await expect(useCase.memberOptions(MANDOR)).rejects.toThrow(/Unauthorized/);
    expect(prisma.costProject.create).not.toHaveBeenCalled();
  });

  it('creates a project in the actor company and checks name and dates', async () => {
    const { prisma, useCase } = setup();
    await useCase.create(MANAGER, { name: 'Gudang A', budget: 1000, startDate: START, endDate: END });
    expect(prisma.costProject.create.mock.calls[0]![0].data).toEqual({
      name: 'Gudang A', budget: 1000, startDate: START, endDate: END, budgetType: 'RAP', marginPercent: 0, imageUrl: null, tenantId: 't-1', createdById: 'u-pm',
    });
    await expect(useCase.create(MANAGER, { name: 'B', startDate: END, endDate: START })).rejects.toThrow(/Invalid date range/);
    // Saat ubah, tanggal yang tidak dikirim diambil dari data lama.
    await expect(useCase.update(MANAGER, 'p-1', { endDate: new Date('2025-12-31') })).rejects.toThrow(/Invalid date range/);
  });

  it('sets RAB margin, forces RAP margin to 0 and locks the type once WBS is priced', async () => {
    const { prisma, useCase } = setup();
    await useCase.create(MANAGER, { name: 'A', startDate: START, endDate: END, budgetType: 'RAB', marginPercent: 30 });
    expect(prisma.costProject.create.mock.calls[0]![0].data).toMatchObject({ budgetType: 'RAB', marginPercent: 30 });
    await useCase.create(MANAGER, { name: 'B', startDate: START, endDate: END, budgetType: 'RAP', marginPercent: 30 });
    expect(prisma.costProject.create.mock.calls[1]![0].data).toMatchObject({ budgetType: 'RAP', marginPercent: 0 });
    await expect(useCase.create(MANAGER, { name: 'C', startDate: START, endDate: END, budgetType: 'RAB' })).rejects.toThrow(/margin wajib diisi/);

    // Ganti RAP -> RAB saat WBS belum punya harga: boleh, margin wajib.
    await useCase.update(MANAGER, 'p-1', { budgetType: 'RAB', marginPercent: 25 });
    expect(prisma.costProject.update.mock.calls[0]![0].data).toMatchObject({ budgetType: 'RAB', marginPercent: 25 });
    await expect(useCase.update(MANAGER, 'p-1', { budgetType: 'RAB' })).rejects.toThrow(/margin wajib diisi/);

    // WBS sudah punya harga: jenis terkunci, margin tetap boleh diubah.
    prisma.costWbsCost.count.mockResolvedValue(3);
    await expect(useCase.update(MANAGER, 'p-1', { budgetType: 'RAB', marginPercent: 25 })).rejects.toThrow(/Conflict: jenis anggaran/);
    prisma.costProject.findFirst.mockImplementation(async (args: any) =>
      'name' in args.where ? null : args.include ? { id: args.where.id } : { id: args.where.id, startDate: START, endDate: END, budgetType: 'RAB', marginPercent: '30.00' },
    );
    await useCase.update(MANAGER, 'p-1', { marginPercent: 20 });
    expect(prisma.costProject.update.mock.calls.at(-1)![0].data).toMatchObject({ budgetType: 'RAB', marginPercent: 20 });
  });

  it('rejects duplicate names within the company only', async () => {
    const { prisma, useCase } = setup({ duplicate: { id: 'other' } });
    await expect(useCase.create(MANAGER, { name: 'Gudang A', startDate: START, endDate: END })).rejects.toThrow(/Conflict: Proyek "Gudang A"/);
    expect(prisma.costProject.findFirst.mock.calls[0]![0].where).toEqual({ tenantId: 't-1', name: 'Gudang A' });
    await expect(useCase.update(MANAGER, 'p-1', { name: 'Gudang A' })).rejects.toThrow(/Conflict/);
    expect(prisma.costProject.findFirst.mock.calls.at(-1)![0].where).toEqual({ tenantId: 't-1', name: 'Gudang A', id: { not: 'p-1' } });
  });

  it('replaces members with active project managers and mandor of the company', async () => {
    const { prisma, useCase } = setup();
    prisma.user.findMany.mockResolvedValue([{ id: 'u-1' }, { id: 'u-2' }]);
    await useCase.setMembers(MANAGER, 'p-1', ['u-1', 'u-2', 'u-1']);
    expect(prisma.user.findMany.mock.calls[0]![0].where).toEqual({
      id: { in: ['u-1', 'u-2'] }, tenantId: 't-1', isActive: true, role: { in: ['project_manager', 'mandor'] },
    });
    expect(prisma.costProjectMember.deleteMany).toHaveBeenCalledWith({ where: { projectId: 'p-1', userId: { notIn: ['u-1', 'u-2'] } } });
    expect(prisma.costProjectMember.createMany.mock.calls[0]![0]).toEqual({
      data: [
        { projectId: 'p-1', userId: 'u-1', assignedById: 'u-pm' },
        { projectId: 'p-1', userId: 'u-2', assignedById: 'u-pm' },
      ],
      skipDuplicates: true,
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('rejects members outside the company, inactive, or with other roles', async () => {
    const { prisma, useCase } = setup();
    prisma.user.findMany.mockResolvedValue([{ id: 'u-1' }]);
    await expect(useCase.setMembers(MANAGER, 'p-1', ['u-1', 'u-sales'])).rejects.toThrow(/Invalid members/);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('replaces CBS categories, allowing inactive ones only if already selected', async () => {
    const { prisma, useCase } = setup();
    prisma.costProjectCategory.findMany.mockResolvedValue([{ categoryId: 'c-old' }]);
    prisma.costCategory.findMany.mockResolvedValue([{ id: 'c-1' }, { id: 'c-old' }]);
    await useCase.setCategories(MANAGER, 'p-1', ['c-1', 'c-old']);
    expect(prisma.costCategory.findMany.mock.calls[0]![0].where).toEqual({
      id: { in: ['c-1', 'c-old'] }, tenantId: 't-1', OR: [{ isActive: true }, { id: { in: ['c-old'] } }],
    });
    expect(prisma.costProjectCategory.deleteMany).toHaveBeenCalledWith({ where: { projectId: 'p-1', categoryId: { notIn: ['c-1', 'c-old'] } } });

    prisma.costCategory.findMany.mockResolvedValue([]);
    await expect(useCase.setCategories(MANAGER, 'p-1', ['c-other-company'])).rejects.toThrow(/Invalid categories/);
  });

  it('clears members when given an empty list, and lists member options', async () => {
    const { prisma, useCase } = setup();
    await useCase.setMembers(MANAGER, 'p-1', []);
    expect(prisma.user.findMany).not.toHaveBeenCalled();
    expect(prisma.costProjectMember.deleteMany).toHaveBeenCalledWith({ where: { projectId: 'p-1', userId: { notIn: [] } } });
    await useCase.memberOptions(MANAGER);
    expect(prisma.user.findMany.mock.calls[0]![0].where).toEqual({ tenantId: 't-1', isActive: true, role: { in: ['project_manager', 'mandor'] } });
  });

  it('blocks deleting a project with cost outs and removing categories they use', async () => {
    const { prisma, useCase } = setup();
    prisma.costOut.count.mockResolvedValue(3);
    await expect(useCase.remove(MANAGER, 'p-1')).rejects.toThrow('Conflict: proyek sudah memiliki 3 pengeluaran');
    prisma.costOutItem.findMany.mockResolvedValue([{ category: { name: 'Upah' } }]);
    await expect(useCase.setCategories(MANAGER, 'p-1', [])).rejects.toThrow('Conflict: kategori Upah masih dipakai di pengeluaran proyek');
    expect(prisma.costProject.delete).not.toHaveBeenCalled();
  });

  it('blocks deleting a project that has cost in records', async () => {
    const { prisma, useCase } = setup();
    prisma.costIn.count.mockResolvedValue(2);
    await expect(useCase.remove(MANAGER, 'p-1')).rejects.toThrow('Conflict: proyek sudah memiliki 2 pemasukan');
    expect(prisma.costProject.delete).not.toHaveBeenCalled();
  });

  it('deletes own projects', async () => {
    const { prisma, useCase } = setup();
    await useCase.remove(MANAGER, 'p-1');
    expect(prisma.costProject.delete).toHaveBeenCalledWith({ where: { id: 'p-1' } });
  });

  it('keeps projects that already have a WBS', async () => {
    const { prisma, useCase } = setup();
    prisma.costWbsItem.count.mockResolvedValue(3);
    await expect(useCase.remove(MANAGER, 'p-1')).rejects.toThrow(/Conflict: proyek sudah memiliki 3 pekerjaan WBS/);
    expect(prisma.costProject.delete).not.toHaveBeenCalled();
  });

  it('keeps CBS categories that the project RAB still uses', async () => {
    const { prisma, useCase } = setup();
    prisma.costWbsCost.findMany.mockResolvedValue([{ category: { name: 'Material' } }]);
    await expect(useCase.setCategories(MANAGER, 'p-1', [])).rejects.toThrow(/Conflict: kategori Material masih dipakai di RAB/);
    expect(prisma.costWbsCost.findMany.mock.calls[0]![0].where).toEqual({ wbsItem: { projectId: 'p-1' }, categoryId: { notIn: [] } });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe('cost project validation', () => {
  it('reads project input with date-only values', async () => {
    const { validateCostProjectInput } = await import('../src/presentation/validation/costProject.js');
    expect(
      validateCostProjectInput({ name: ' Gudang A ', location: '', budget: 1500000.5, startDate: '2026-01-01', endDate: '2026-06-30', isTerminByProgress: true })
    ).toEqual({
      name: 'Gudang A',
      location: null,
      budget: 1500000.5,
      startDate: new Date('2026-01-01T00:00:00.000Z'),
      endDate: new Date('2026-06-30T00:00:00.000Z'),
      isTerminByProgress: true,
    });
    expect(validateCostProjectInput({ status: 'HOLD' }, true)).toEqual({ status: 'HOLD' });
  });

  it('rejects bad project input', async () => {
    const { validateCostProjectInput } = await import('../src/presentation/validation/costProject.js');
    expect(() => validateCostProjectInput({ name: 'A', startDate: '2026-01-01' })).toThrow(/endDate is required/);
    expect(() => validateCostProjectInput({ name: 'A', startDate: '2026-02-30', endDate: '2026-03-01' })).toThrow(/Invalid startDate/);
    expect(() => validateCostProjectInput({ name: 'A', startDate: '01/01/2026', endDate: '2026-03-01' })).toThrow(/Invalid startDate/);
    expect(() => validateCostProjectInput({ budget: -1 }, true)).toThrow(/at least 0/);
    expect(() => validateCostProjectInput({ status: 'DONE' }, true)).toThrow(/status must be one of/);
    expect(() => validateCostProjectInput({ progress: 50 }, true)).toThrow(/Unsupported field/);
    expect(() => validateCostProjectInput({ tenantId: 't-2' }, true)).toThrow(/Unsupported field/);
    expect(() => validateCostProjectInput({ name: '   ' }, true)).toThrow(/cannot be empty/);
    expect(validateCostProjectInput({ budgetType: 'RAB', marginPercent: 30.5 }, true)).toEqual({ budgetType: 'RAB', marginPercent: 30.5 });
    expect(() => validateCostProjectInput({ budgetType: 'RAX' }, true)).toThrow(/budgetType must be one of/);
    expect(() => validateCostProjectInput({ marginPercent: 100 }, true)).toThrow(/at most 99.99/);
    expect(() => validateCostProjectInput({ marginPercent: 10.555 }, true)).toThrow(/maksimal 2 angka desimal/);
  });

  it('reads list queries and id lists', async () => {
    const { validateCostProjectQuery, validateIdList } = await import('../src/presentation/validation/costProject.js');
    expect(validateCostProjectQuery({ page: '2', search: ' a ', status: 'FINISH' })).toEqual({ page: 2, limit: 10, search: 'a', status: 'FINISH' });
    expect(() => validateCostProjectQuery({ status: 'x' })).toThrow(/status must be one of/);
    expect(validateIdList({ userIds: ['u-1'] }, 'userIds')).toEqual(['u-1']);
    expect(validateIdList({ categoryIds: [] }, 'categoryIds')).toEqual([]);
    expect(() => validateIdList({ userIds: [1] }, 'userIds')).toThrow(/Invalid userIds/);
    expect(() => validateIdList({}, 'categoryIds')).toThrow(/categoryIds is required/);
  });
});

describe('CostProjectUseCase wizard', () => {
  const BASE = { name: 'Gudang A', budget: 1000, startDate: START, endDate: END };
  const IMAGE = { originalname: 'foto proyek.png', mimetype: 'image/png', buffer: Buffer.from('x') };

  it('creates the project, termins, categories and image together', async () => {
    const { prisma, storage, useCase } = setup();
    prisma.costProject.create.mockResolvedValue({ id: 'p-new' });
    prisma.costCategory.count.mockResolvedValue(2);
    await useCase.create(
      MANAGER,
      { ...BASE, isTerminByProgress: true },
      {
        termins: [
          { description: 'DP', nominal: 400, progressPercent: 0 },
          { description: null, nominal: 600, progressPercent: 100 },
        ],
        categoryIds: ['c-1', 'c-2', 'c-1'],
        canPlan: true,
      },
      IMAGE
    );
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    const path = storage.upload.mock.calls[0]![0] as string;
    expect(path).toMatch(/^t-1\/cost\/projects\/\d+_foto_proyek\.png$/);
    expect(prisma.costProject.create.mock.calls[0]![0].data.imageUrl).toBe(`http://files/uploads/${path}`);
    expect(prisma.costCategory.count.mock.calls[0]![0].where).toEqual({ id: { in: ['c-1', 'c-2'] }, tenantId: 't-1', isActive: true });
    expect(prisma.costTermin.createMany.mock.calls[0]![0].data).toEqual([
      { projectId: 'p-new', category: 'TERMIN', sequence: 1, description: 'DP', nominal: 400, progressPercent: 0, createdById: 'u-pm' },
      { projectId: 'p-new', category: 'TERMIN', sequence: 2, description: null, nominal: 600, progressPercent: 100, createdById: 'u-pm' },
    ]);
    expect(prisma.costProjectCategory.createMany.mock.calls[0]![0].data).toEqual([
      { projectId: 'p-new', categoryId: 'c-1', selectedById: 'u-pm' },
      { projectId: 'p-new', categoryId: 'c-2', selectedById: 'u-pm' },
    ]);
  });

  it('removes the uploaded image when saving fails', async () => {
    const { prisma, storage, useCase } = setup();
    prisma.costProject.create.mockRejectedValue(new Error('db down'));
    await expect(useCase.create(MANAGER, BASE, undefined, IMAGE)).rejects.toThrow(/db down/);
    expect(storage.remove).toHaveBeenCalledWith([storage.upload.mock.calls[0]![0]]);
  });

  it('checks termin rules, planning access and categories before saving', async () => {
    const { prisma, storage, useCase } = setup();
    const termin = { description: null, nominal: 100, progressPercent: null };
    await expect(useCase.create(MANAGER, BASE, { termins: [termin], categoryIds: [], canPlan: false })).rejects.toThrow(/Unauthorized/);
    await expect(useCase.create(MANAGER, BASE, { termins: [{ ...termin, nominal: 0 }], categoryIds: [], canPlan: true })).rejects.toThrow(/nominal Termin 1/);
    await expect(
      useCase.create(MANAGER, BASE, { termins: [{ ...termin, progressPercent: 50 }], categoryIds: [], canPlan: true })
    ).rejects.toThrow(/berbasis progress/);
    const byProgress = { ...BASE, isTerminByProgress: true };
    await expect(useCase.create(MANAGER, byProgress, { termins: [termin], categoryIds: [], canPlan: true })).rejects.toThrow(/wajib diisi/);
    await expect(
      useCase.create(MANAGER, byProgress, {
        termins: [{ ...termin, progressPercent: 50 }, { ...termin, progressPercent: 50 }],
        categoryIds: [],
        canPlan: true,
      })
    ).rejects.toThrow(/Termin 2 harus lebih besar/);
    prisma.costCategory.count.mockResolvedValue(1);
    await expect(useCase.create(MANAGER, BASE, { termins: [], categoryIds: ['c-1', 'c-x'], canPlan: false })).rejects.toThrow(/Invalid categories/);
    expect(prisma.costProject.create).not.toHaveBeenCalled();
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('replaces or removes the image when updating and deletes the old file', async () => {
    const { prisma, storage, useCase } = setup({ owned: { id: 'p-1', startDate: START, endDate: END, imageUrl: 'http://files/uploads/t-1/cost/projects/old.png' } });
    await useCase.update(MANAGER, 'p-1', { name: 'Baru' }, IMAGE);
    expect(prisma.costProject.update.mock.calls[0]![0].data.imageUrl).toMatch(/^http:\/\/files\/uploads\/t-1\/cost\/projects\/\d+_foto_proyek\.png$/);
    expect(storage.remove).toHaveBeenCalledWith(['t-1/cost/projects/old.png']);
    await useCase.update(MANAGER, 'p-1', {}, undefined, true);
    expect(prisma.costProject.update.mock.calls[1]![0].data).toEqual({ imageUrl: null });
  });
});

describe('cost project wizard validation', () => {
  it('reads multipart data, termins and category ids', async () => {
    const { readProjectBody, validateCostProjectSetup } = await import('../src/presentation/validation/costProject.js');
    const body = readProjectBody({
      data: JSON.stringify({
        name: 'Gudang A',
        startDate: '2026-01-01',
        endDate: '2026-06-30',
        termins: [{ description: ' DP ', nominal: 1000.5 }],
        categoryIds: ['c-1'],
      }),
    });
    expect(validateCostProjectSetup(body)).toEqual({
      project: { name: 'Gudang A', startDate: new Date('2026-01-01T00:00:00.000Z'), endDate: new Date('2026-06-30T00:00:00.000Z') },
      termins: [{ description: 'DP', nominal: 1000.5, progressPercent: null }],
      categoryIds: ['c-1'],
    });
    expect(() => readProjectBody({ data: '{bad' })).toThrow(/JSON/);
    const base = { name: 'A', startDate: '2026-01-01', endDate: '2026-02-01' };
    expect(() => validateCostProjectSetup({ ...base, termins: 'x' })).toThrow(/termins must be an array/);
    expect(() => validateCostProjectSetup({ ...base, termins: [{ nominal: 1.001 }] })).toThrow(/2 angka desimal/);
    expect(() => validateCostProjectSetup({ ...base, termins: [{ nominal: 1, tenantId: 't' }] })).toThrow(/Unsupported field/);
  });

  it('accepts only small JPG, PNG or WEBP images', async () => {
    const { validateCostProjectImage } = await import('../src/presentation/validation/costProject.js');
    const file = (mimetype: string, size = 10) => ({ originalname: 'a', mimetype, size, buffer: Buffer.from('x') }) as Express.Multer.File;
    expect(validateCostProjectImage(undefined)).toBeUndefined();
    expect(validateCostProjectImage(file('image/webp'))).toMatchObject({ mimetype: 'image/webp' });
    expect(() => validateCostProjectImage(file('application/pdf'))).toThrow(/JPG, PNG, atau WEBP/);
    expect(() => validateCostProjectImage(file('image/png', 6 * 1024 * 1024))).toThrow(/5 MB/);
  });
});
