import { jest } from '@jest/globals';
import { Prisma } from '@prisma/client';
import { CostOutUseCase, itemTotal, type CostOutActor } from '../src/usecases/cost/CostOutUseCase.js';

type Mock = jest.Mock<(...args: any[]) => any>;
const fn = (value?: unknown): Mock => jest.fn<(...args: any[]) => any>().mockResolvedValue(value);

const PM: CostOutActor = { tenantId: 't-1', userId: 'u-pm', seeAll: true, canCreate: true, canApprove: true };
const MANDOR: CostOutActor = { tenantId: 't-1', userId: 'u-md', seeAll: false, canCreate: true, canApprove: false };
const VIEWER: CostOutActor = { tenantId: 't-1', userId: 'u-v', seeAll: false, canCreate: false, canApprove: false };
const T0 = new Date('2026-01-01T00:00:00Z');
const PAY = { accountId: 'acc-1', categoryId: 'fc-1', paymentDate: new Date('2026-12-11T00:00:00Z') };
const NOTA = { originalname: 'nota toko.pdf', mimetype: 'application/pdf', buffer: Buffer.from('x') };
const INPUT = {
  wbsItemId: 'w-leaf',
  vendorId: 'v-1',
  activityName: 'Beli semen',
  transactionDate: new Date('2026-12-01'),
  items: [
    { categoryId: 'c-1', description: 'Semen', unitCost: 65000.5, quantity: 10 },
    { categoryId: 'c-1', description: 'Pasir', unitCost: 1000, quantity: 2.555 },
  ],
};

const wbsItem = (id: string, parentId: string | null) => ({ id, parentId, description: `Pekerjaan ${id}`, volume: '1', unit: 'ls', sortOrder: 0, createdAt: T0, costs: [] });
const row = (over: Record<string, unknown> = {}) => ({
  id: 'co-1',
  activityName: 'Beli semen',
  transactionDate: new Date('2026-12-01T00:00:00Z'),
  totalAmount: '652560.00',
  status: 'PENDING',
  createdAt: T0,
  wbsItemId: 'w-leaf',
  wbsItem: { description: 'Pekerjaan w-leaf' },
  vendor: { id: 'v-1', name: 'TB Maju' },
  submittedBy: { id: 'u-md', name: 'Mandor' },
  _count: { items: 2 },
  notaFileName: 'a.pdf',
  notaFileUrl: '/uploads/t-1/cost/p-1/cost-out/nota/a.pdf',
  notaFileType: 'application/pdf',
  paymentProofFileName: null,
  paymentProofFileUrl: null,
  paymentProofFileType: null,
  reviewedBy: null,
  reviewedAt: null,
  rejectionReason: null,
  updatedAt: T0,
  items: [],
  submittedById: 'u-md',
  ...over,
});

function setup(over: { project?: unknown; costOut?: unknown; wbsLeaf?: unknown; vendor?: unknown; updated?: number; balance?: number } = {}) {
  const project = 'project' in over ? over.project : { id: 'p-1', name: 'Gudang', budget: '1000000.00' };
  const storage = {
    upload: fn({}),
    getPublicUrl: jest.fn((path: string) => ({ publicUrl: `/uploads/${path}` })),
    getFilePathFromPublicUrl: jest.fn((url: string) => url.replace('/uploads/', '')),
    remove: fn({}),
  };
  const prisma: any = {
    costProject: { findFirst: fn(project) },
    costProjectCategory: {
      findMany: jest.fn(async (args: any) =>
        args.select?.categoryId ? [{ categoryId: 'c-1' }] : [{ category: { id: 'c-1', name: 'Material', costType: 'PER_ITEM', isActive: true } }]
      ),
    },
    costWbsItem: {
      findMany: fn([wbsItem('w-root', null), wbsItem('w-leaf', 'w-root')]),
      findFirst: fn('wbsLeaf' in over ? over.wbsLeaf : { id: 'w-leaf', _count: { children: 0 } }),
    },
    costVendor: { findFirst: fn('vendor' in over ? over.vendor : { id: 'v-1' }), findMany: fn([{ id: 'v-1', name: 'TB Maju' }]) },
    costItemDescription: { findMany: fn([{ description: 'Semen' }]) },
    costOut: {
      findMany: fn([row()]),
      findFirst: fn('costOut' in over ? over.costOut : row()),
      groupBy: fn([
        { status: 'APPROVED', _sum: { totalAmount: '300000.00' }, _count: { _all: 2 } },
        { status: 'PENDING', _sum: { totalAmount: '200000.00' }, _count: { _all: 1 } },
        { status: 'IN_REVIEW', _sum: { totalAmount: '100000.00' }, _count: { _all: 1 } },
        { status: 'REJECTED', _sum: { totalAmount: '50000.00' }, _count: { _all: 3 } },
      ]),
      create: fn({ id: 'co-1' }),
      updateMany: fn({ count: over.updated ?? 1 }),
      deleteMany: fn({ count: 1 }),
    },
    costOutItem: { deleteMany: fn({}), createMany: fn({}) },
    financeAccount: { findFirst: fn({ id: 'acc-1', isActive: true, openingBalance: new Prisma.Decimal(over.balance ?? 10_000_000) }) },
    financeExpenseCategory: { findFirst: fn({ isActive: true }) },
    financeTransaction: { findFirst: fn(null), groupBy: fn([]), create: fn({}) },
  };
  prisma.$transaction = jest.fn(async (callback: any) => callback(prisma));
  return { prisma, storage, useCase: new CostOutUseCase(prisma as never, storage as never) };
}

describe('CostOutUseCase', () => {
  it('lists cost outs with WBS codes and an approval-based summary', async () => {
    const { prisma, useCase } = setup();
    const result = await useCase.list(PM, 'p-1', 'PENDING');
    expect(prisma.costOut.findMany.mock.calls[0][0].where).toEqual({ projectId: 'p-1', status: 'PENDING' });
    expect(result.costOuts[0]).toMatchObject({ transactionDate: '2026-12-01', wbsItem: { code: '1.1' }, itemCount: 2 });
    expect(result.summary).toEqual({
      budget: '1000000.00',
      totalRab: '0.00',
      costLimit: '0.00',
      availableCostLimit: '-600000.00',
      approved: '300000.00',
      pending: '300000.00',
      pendingCount: 2,
      rejectedCount: 3,
      remainingBudget: '700000.00',
      availableBudget: '400000.00',
    });
  });

  it('scopes projects to members for users without cost.projects.manage', async () => {
    const { prisma, useCase } = setup();
    await useCase.list(MANDOR, 'p-1');
    expect(prisma.costProject.findFirst.mock.calls[0][0].where).toEqual({ id: 'p-1', tenantId: 't-1', members: { some: { userId: 'u-md' } } });
  });

  it('returns not found for another company or a non-member project', async () => {
    const { storage, useCase } = setup({ project: null });
    await expect(useCase.list(PM, 'p-x')).rejects.toThrow('not found');
    await expect(useCase.create(PM, 'p-x', INPUT, NOTA)).rejects.toThrow('not found');
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('offers leaf WBS items, active vendors and project categories', async () => {
    const { useCase } = setup();
    const result = await useCase.options(MANDOR, 'p-1');
    expect(result.wbsItems.map((item) => item.code)).toEqual(['1.1']);
    expect(result).toMatchObject({ vendors: [{ id: 'v-1', name: 'TB Maju' }], categories: [{ id: 'c-1', name: 'Material' }], descriptions: ['Semen'] });
  });

  it('computes item totals on the server and stores the nota under the company folder', async () => {
    expect(itemTotal({ unitCost: 1000, quantity: 2.555 }).toFixed(2)).toBe('2555.00');
    const { prisma, storage, useCase } = setup();
    await useCase.create(MANDOR, 'p-1', INPUT, NOTA);
    expect(storage.upload.mock.calls[0][0]).toMatch(/^t-1\/cost\/p-1\/cost-out\/nota\/\d+_nota_toko\.pdf$/);
    const data = prisma.costOut.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ projectId: 'p-1', submittedById: 'u-md', notaFileName: 'nota toko.pdf' });
    expect(data.totalAmount.toFixed(2)).toBe('652560.00');
    expect(data.items.create.map((item: any) => [item.sortOrder, item.total.toFixed(2)])).toEqual([[0, '650005.00'], [1, '2555.00']]);
    expect(data.status).toBeUndefined();
  });

  it.each([
    ['a parent WBS item', { wbsLeaf: { id: 'w-root', _count: { children: 1 } } }, 'paling bawah'],
    ['a WBS item of another project', { wbsLeaf: null }, 'Invalid wbsItemId'],
    ['an inactive or foreign vendor', { vendor: null }, 'Invalid vendorId'],
  ])('rejects %s and removes the uploaded nota', async (_name, over, message) => {
    const { prisma, storage, useCase } = setup(over);
    await expect(useCase.create(PM, 'p-1', INPUT, NOTA)).rejects.toThrow(message);
    expect(prisma.costOut.create).not.toHaveBeenCalled();
    expect(storage.remove).toHaveBeenCalledTimes(1);
  });

  it('accepts an expense without a WBS item or vendor', async () => {
    const { prisma, useCase } = setup();
    await useCase.create(PM, 'p-1', { ...INPUT, wbsItemId: null, vendorId: null }, NOTA);
    expect(prisma.costWbsItem.findFirst).not.toHaveBeenCalled();
    expect(prisma.costVendor.findFirst).not.toHaveBeenCalled();
    expect(prisma.costOut.create.mock.calls[0][0].data).toMatchObject({ wbsItemId: null, vendorId: null });
  });

  it('records a cost out without submission: approved with a Finance expense in one transaction', async () => {
    const { prisma, storage, useCase } = setup();
    prisma.costOut.create = fn({ id: 'co-1', totalAmount: new Prisma.Decimal('652560.00'), activityName: 'Beli material' });
    await useCase.record(PM, 'p-1', INPUT, NOTA, { ...NOTA, originalname: 'transfer.png', mimetype: 'image/png' }, PAY);
    expect(storage.upload).toHaveBeenCalledTimes(2);
    expect(prisma.costOut.updateMany.mock.calls[0][0]).toMatchObject({ where: { id: 'co-1', status: { in: ['PENDING'] } }, data: { status: 'APPROVED', reviewedById: PM.userId } });
    expect(prisma.financeTransaction.create.mock.calls[0][0].data).toMatchObject({ source: 'COST_OUT', sourceId: 'co-1', accountId: 'acc-1', categoryId: 'fc-1' });
  });

  it('removes both uploaded files when recording fails on a short balance', async () => {
    const { prisma, storage, useCase } = setup({ balance: 10 });
    prisma.costOut.create = fn({ id: 'co-1', totalAmount: new Prisma.Decimal('652560.00'), activityName: 'Beli material' });
    await expect(useCase.record(PM, 'p-1', INPUT, NOTA, NOTA, PAY)).rejects.toThrow('saldo rekening tidak cukup');
    expect(storage.remove).toHaveBeenCalledTimes(2);
    expect(prisma.financeTransaction.create).not.toHaveBeenCalled();
  });

  it('rejects categories outside the project and a zero total', async () => {
    const { useCase } = setup();
    await expect(useCase.create(PM, 'p-1', { ...INPUT, items: [{ ...INPUT.items[0], categoryId: 'c-x' }] }, NOTA)).rejects.toThrow('kategori CBS');
    await expect(useCase.create(PM, 'p-1', { ...INPUT, items: [{ ...INPUT.items[0], unitCost: 0 }] }, NOTA)).rejects.toThrow('lebih dari 0');
  });

  it('requires cost.out.create to submit and cost.out.approve to review', async () => {
    const { storage, useCase } = setup();
    await expect(useCase.create(VIEWER, 'p-1', INPUT, NOTA)).rejects.toThrow('Unauthorized');
    await expect(useCase.process(MANDOR, 'p-1', 'co-1')).rejects.toThrow('Unauthorized');
    await expect(useCase.approve(MANDOR, 'p-1', 'co-1', NOTA, PAY)).rejects.toThrow('Unauthorized');
    await expect(useCase.reject(MANDOR, 'p-1', 'co-1', 'x')).rejects.toThrow('Unauthorized');
    await expect(useCase.approvals(MANDOR)).rejects.toThrow('Unauthorized');
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('moves a pending cost out to review, then approves it with a payment proof', async () => {
    const { prisma, storage, useCase } = setup();
    await useCase.process(PM, 'p-1', 'co-1');
    expect(prisma.costOut.updateMany.mock.calls[0][0]).toMatchObject({ where: { id: 'co-1', status: { in: ['PENDING'] } }, data: { status: 'IN_REVIEW', reviewedById: 'u-pm' } });
    await useCase.approve(PM, 'p-1', 'co-1', { ...NOTA, originalname: 'transfer.png', mimetype: 'image/png' }, PAY);
    expect(storage.upload.mock.calls[0][0]).toMatch(/cost-out\/bukti\/\d+_transfer\.png$/);
    expect(prisma.costOut.updateMany.mock.calls[1][0]).toMatchObject({
      where: { status: { in: ['PENDING', 'IN_REVIEW'] } },
      data: { status: 'APPROVED', paymentProofFileName: 'transfer.png', paymentProofFileType: 'image/png', rejectionReason: null },
    });
    const expense = prisma.financeTransaction.create.mock.calls[0][0].data;
    expect(expense).toMatchObject({
      tenantId: 't-1',
      number: 'TRX-202612-0001',
      type: 'EXPENSE',
      status: 'CONFIRMED',
      source: 'COST_OUT',
      sourceId: 'co-1',
      accountId: 'acc-1',
      categoryId: 'fc-1',
      projectId: 'p-1',
      description: 'Beli semen',
      transactionDate: PAY.paymentDate,
    });
    expect(expense.amount.toFixed(2)).toBe('652560.00');
    expect(expense.attachments.create[0]).toMatchObject({ fileName: 'transfer.png', fileType: 'image/png' });
  });

  it('refuses to approve when the paying account balance is short, before uploading', async () => {
    const { prisma, storage, useCase } = setup({ balance: 500000 });
    await expect(useCase.approve(PM, 'p-1', 'co-1', NOTA, PAY)).rejects.toThrow('saldo rekening tidak cukup');
    expect(storage.upload).not.toHaveBeenCalled();
    expect(prisma.costOut.updateMany).not.toHaveBeenCalled();
    const inactive = setup();
    inactive.prisma.financeExpenseCategory.findFirst.mockResolvedValue({ isActive: false });
    await expect(inactive.useCase.approve(PM, 'p-1', 'co-1', NOTA, PAY)).rejects.toThrow('kategori pengeluaran sudah nonaktif');
  });

  it('rejects with a reason', async () => {
    const { prisma, useCase } = setup();
    await useCase.reject(PM, 'p-1', 'co-1', 'Nota tidak jelas');
    expect(prisma.costOut.updateMany.mock.calls[0][0].data).toMatchObject({ status: 'REJECTED', rejectionReason: 'Nota tidak jelas' });
  });

  it('refuses to approve a decided cost out and cleans up when the status changed meanwhile', async () => {
    const decided = setup({ costOut: row({ status: 'APPROVED' }) });
    await expect(decided.useCase.approve(PM, 'p-1', 'co-1', NOTA, PAY)).rejects.toThrow('Conflict');
    expect(decided.storage.upload).not.toHaveBeenCalled();
    const raced = setup({ updated: 0 });
    await expect(raced.useCase.approve(PM, 'p-1', 'co-1', NOTA, PAY)).rejects.toThrow('Conflict: status pengajuan sudah berubah');
    expect(raced.storage.remove).toHaveBeenCalledTimes(1);
    await expect(raced.useCase.process(PM, 'p-1', 'co-1')).rejects.toThrow('Conflict');
  });

  it('lets only the submitter delete a pending or rejected cost out, together with its nota', async () => {
    const own = setup();
    await own.useCase.remove(MANDOR, 'p-1', 'co-1');
    expect(own.prisma.costOut.deleteMany).toHaveBeenCalledWith({ where: { id: 'co-1', status: { in: ['PENDING', 'REJECTED'] } } });
    const rejected = setup({ costOut: row({ status: 'REJECTED' }) });
    await rejected.useCase.remove(MANDOR, 'p-1', 'co-1');
    expect(rejected.prisma.costOut.deleteMany).toHaveBeenCalled();
    expect(own.storage.remove).toHaveBeenCalledWith(['t-1/cost/p-1/cost-out/nota/a.pdf']);
    await expect(own.useCase.remove(PM, 'p-1', 'co-1')).rejects.toThrow('Unauthorized');
    const reviewed = setup({ costOut: row({ status: 'IN_REVIEW' }) });
    await expect(reviewed.useCase.remove(MANDOR, 'p-1', 'co-1')).rejects.toThrow('Conflict');
    expect(reviewed.prisma.costOut.deleteMany).not.toHaveBeenCalled();
  });

  it('updates a pending cost out, replacing items and keeping the nota', async () => {
    const { prisma, storage, useCase } = setup();
    await useCase.update(MANDOR, 'p-1', 'co-1', INPUT);
    const call = prisma.costOut.updateMany.mock.calls[0][0];
    expect(call.where).toEqual({ id: 'co-1', status: { in: ['PENDING', 'REJECTED'] } });
    expect(call.data).toMatchObject({ activityName: 'Beli semen', status: 'PENDING', reviewedById: null, rejectionReason: null });
    expect(call.data.totalAmount.toFixed(2)).toBe('652560.00');
    expect(call.data.notaFileUrl).toBeUndefined();
    expect(prisma.costOutItem.deleteMany).toHaveBeenCalledWith({ where: { costOutId: 'co-1' } });
    expect(prisma.costOutItem.createMany.mock.calls[0][0].data).toHaveLength(2);
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('resubmits a rejected cost out and replaces the nota', async () => {
    const { prisma, storage, useCase } = setup({ costOut: row({ status: 'REJECTED', rejectionReason: 'Nota buram' }) });
    await useCase.update(MANDOR, 'p-1', 'co-1', INPUT, NOTA);
    expect(prisma.costOut.updateMany.mock.calls[0][0].data.notaFileUrl).toMatch(/^\/uploads\/t-1\/cost\/p-1\/cost-out\/nota\//);
    expect(storage.remove).toHaveBeenCalledWith(['t-1/cost/p-1/cost-out/nota/a.pdf']);
  });

  it('locks approved cost outs and other submitters out of editing', async () => {
    const approved = setup({ costOut: row({ status: 'APPROVED' }) });
    await expect(approved.useCase.update(MANDOR, 'p-1', 'co-1', INPUT, NOTA)).rejects.toThrow('Conflict');
    expect(approved.storage.upload).not.toHaveBeenCalled();
    await expect(approved.useCase.remove(MANDOR, 'p-1', 'co-1')).rejects.toThrow('Conflict');
    const other = setup();
    await expect(other.useCase.update(PM, 'p-1', 'co-1', INPUT)).rejects.toThrow('Unauthorized');
    const raced = setup({ updated: 0 });
    await expect(raced.useCase.update(MANDOR, 'p-1', 'co-1', INPUT, NOTA)).rejects.toThrow('Conflict');
    expect(raced.prisma.costOutItem.createMany).not.toHaveBeenCalled();
    expect(raced.storage.remove).toHaveBeenCalledWith([expect.stringMatching(/cost-out\/nota\/\d+_nota_toko\.pdf$/)]);
  });

  it('returns not found for a cost out of another project', async () => {
    const { useCase } = setup({ costOut: null });
    await expect(useCase.detail(PM, 'p-1', 'co-x')).rejects.toThrow('not found');
    await expect(useCase.reject(PM, 'p-1', 'co-x', 'x')).rejects.toThrow('not found');
  });

  it('shows detail actions by role and status', async () => {
    const { useCase } = setup();
    expect(await useCase.detail(MANDOR, 'p-1', 'co-1')).toMatchObject({ canDelete: true, canEdit: true, canReview: false, paymentProof: null });
    expect(await useCase.detail(PM, 'p-1', 'co-1')).toMatchObject({ canDelete: false, canEdit: false, canReview: true });
  });

  it('builds the approval queue from visible projects only', async () => {
    const { prisma, useCase } = setup();
    prisma.costOut.findMany.mockResolvedValue([{ ...row(), project: { id: 'p-1', name: 'Gudang' } }]);
    const result = await useCase.approvals({ ...PM, seeAll: false });
    expect(prisma.costOut.findMany.mock.calls[0][0].where).toEqual({
      status: { in: ['PENDING', 'IN_REVIEW'] },
      project: { tenantId: 't-1', members: { some: { userId: 'u-pm' } } },
    });
    expect(result.summary).toEqual({ count: 1, totalAmount: '652560.00' });
    expect(result.costOuts[0].project).toEqual({ id: 'p-1', name: 'Gudang' });
  });
});

describe('cost out validation', () => {
  const NOW = new Date('2026-12-10T20:00:00Z'); // 11 Des 03:00 WIB
  const items = [{ categoryId: 'c-1', description: ' Semen ', unitCost: 65000.5, quantity: 2.125 }];
  const body = (over: Record<string, unknown> = {}) => ({
    wbsItemId: 'w-1',
    vendorId: 'v-1',
    activityName: ' Beli semen ',
    transactionDate: '2026-12-11',
    items: JSON.stringify(items),
    ...over,
  });

  it('reads a multipart body with JSON items', async () => {
    const { validateCostOutInput } = await import('../src/presentation/validation/costOut.js');
    expect(validateCostOutInput(body(), NOW)).toEqual({
      wbsItemId: 'w-1',
      vendorId: 'v-1',
      activityName: 'Beli semen',
      transactionDate: new Date('2026-12-11T00:00:00Z'),
      items: [{ categoryId: 'c-1', description: 'Semen', unitCost: 65000.5, quantity: 2.125 }],
    });
  });

  it.each([
    ['future date', { transactionDate: '2026-12-12' }, 'masa depan'],
    ['impossible date', { transactionDate: '2026-02-30' }, 'Invalid transactionDate'],
    ['broken JSON', { items: '[{' }, 'format rincian item'],
    ['no items', { items: '[]' }, 'minimal satu item'],
    ['too many items', { items: JSON.stringify(Array.from({ length: 101 }, () => items[0])) }, 'maksimal 100 item'],
    ['zero quantity', { items: JSON.stringify([{ ...items[0], quantity: 0 }]) }, 'jumlah harus lebih dari 0'],
    ['negative price', { items: JSON.stringify([{ ...items[0], unitCost: -1 }]) }, 'at least 0'],
    ['3-decimal price', { items: JSON.stringify([{ ...items[0], unitCost: 1.005 }]) }, 'Invalid unitCost'],
    ['4-decimal quantity', { items: JSON.stringify([{ ...items[0], quantity: 1.0005 }]) }, 'Invalid quantity'],
    ['blank item description', { items: JSON.stringify([{ ...items[0], description: '  ' }]) }, 'cannot be empty'],
    ['client total', { items: JSON.stringify([{ ...items[0], total: 1 }]) }, 'Unsupported field'],
    ['blank activity', { activityName: '   ' }, 'cannot be empty'],
    ['tenant id', { tenantId: 't-2' }, 'Unsupported field'],
  ])('rejects %s', async (_name, over, message) => {
    const { validateCostOutInput } = await import('../src/presentation/validation/costOut.js');
    expect(() => validateCostOutInput(body(over), NOW)).toThrow(message);
  });

  it('reads the paying account and category, dated today in Jakarta', async () => {
    const { validateCostOutPayment } = await import('../src/presentation/validation/costOut.js');
    expect(validateCostOutPayment({ accountId: ' acc-1 ', categoryId: 'fc-1' }, NOW)).toEqual({
      accountId: 'acc-1',
      categoryId: 'fc-1',
      paymentDate: new Date('2026-12-11T00:00:00Z'),
    });
    expect(() => validateCostOutPayment({ accountId: 'acc-1' }, NOW)).toThrow('categoryId');
    expect(validateCostOutPayment({ accountId: 'acc-1', categoryId: 'fc-1', paymentDate: '2026-12-01' }, NOW).paymentDate.toISOString().slice(0, 10)).toBe('2026-12-01');
    expect(() => validateCostOutPayment({ accountId: 'acc-1', categoryId: 'fc-1', paymentDate: '2099-01-01' }, NOW)).toThrow('masa depan');
    expect(() => validateCostOutPayment({ accountId: 'acc-1', categoryId: 'fc-1', tenantId: 'x' }, NOW)).toThrow('Unsupported field');
  });

  it('requires files, a reject reason and a known status filter', async () => {
    const { validateCostOutFile, validateCostOutReject, validateCostOutStatus } = await import('../src/presentation/validation/costOut.js');
    const file = (mimetype: string) => ({ originalname: 'a', mimetype, buffer: Buffer.from('x') }) as Express.Multer.File;
    expect(() => validateCostOutFile(undefined, 'nota')).toThrow('nota is required');
    expect(() => validateCostOutFile(file('application/msword'), 'paymentProof')).toThrow('Invalid paymentProof');
    expect(validateCostOutFile(file('image/jpeg'), 'nota').mimetype).toBe('image/jpeg');
    expect(validateCostOutReject({ reason: ' Nota buram ' })).toBe('Nota buram');
    expect(() => validateCostOutReject({ reason: '  ' })).toThrow('cannot be empty');
    expect(() => validateCostOutReject({})).toThrow('reason is required');
    expect(validateCostOutStatus(undefined)).toBeUndefined();
    expect(validateCostOutStatus('IN_REVIEW')).toBe('IN_REVIEW');
    expect(() => validateCostOutStatus('DONE')).toThrow('Invalid status');
  });
});
