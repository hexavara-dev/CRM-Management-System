import { jest } from '@jest/globals';
import { Prisma } from '@prisma/client';
import { CostInUseCase, type CostInActor } from '../src/usecases/cost/CostInUseCase.js';

type Mock = jest.Mock<(...args: any[]) => any>;
const fn = (value?: unknown): Mock => jest.fn<(...args: any[]) => any>().mockResolvedValue(value);

const PM: CostInActor = { tenantId: 't-1', userId: 'u-pm', seeAll: true, canCreate: true };
const MEMBER: CostInActor = { tenantId: 't-1', userId: 'u-x', seeAll: false, canCreate: false };
const T0 = new Date('2026-01-01T00:00:00Z');
const PROOF = { originalname: 'bukti transfer.pdf', mimetype: 'application/pdf', buffer: Buffer.from('x') };
const INPUT = { terminId: 't2' as string | null, transactionDate: new Date('2026-12-01'), description: 'Bayar termin', amount: 0, accountId: 'acc-1' };

const termin = (id: string, category: 'TERMIN' | 'ADENDUM', sequence: number, nominal: string, paid: string[] = []) => ({
  id,
  category,
  sequence,
  nominal,
  costInAllocations: paid.map((amount) => ({ amount })),
});

function setup(
  over: { project?: unknown; termins?: unknown[]; costIns?: unknown[]; costInRow?: unknown; target?: unknown; finance?: unknown; movements?: unknown[] } = {},
) {
  const project = 'project' in over ? over.project : { id: 'p-1', name: 'Gudang', budget: '1000000.00', isTerminByProgress: true };
  const storage = {
    upload: fn({}),
    getPublicUrl: jest.fn((path: string) => ({ publicUrl: `/uploads/${path}` })),
    getFilePathFromPublicUrl: jest.fn((url: string) => url.replace('/uploads/', '')),
    remove: fn({}),
  };
  const prisma: any = {
    costProject: { findFirst: fn(project) },
    costTermin: { findMany: fn(over.termins ?? []), findFirst: fn('target' in over ? over.target : null), aggregate: jest.fn(async () => ({ _sum: { nominal: (over.termins ?? []).filter((row: any) => row.category === 'ADENDUM').reduce((sum: number, row: any) => sum + Number(row.nominal), 0) } })), },
    costAddendum: { findFirst: fn(null) },
    costInAllocation: { deleteMany: fn({}) },
    costIn: {
      findMany: fn(over.costIns ?? []),
      findFirst: fn('costInRow' in over ? over.costInRow : { id: 'ci-1', proofFileUrl: '/uploads/t-1/cost/p-1/cost-in/a.pdf' }),
      create: fn({ id: 'ci-new' }),
      update: fn({}),
      delete: fn({}),
      findUniqueOrThrow: fn({ proofFileName: 'a.pdf', proofFileUrl: '/uploads/a.pdf', proofFileType: 'application/pdf' }),
    },
    financeAccount: { findFirst: fn({ id: 'acc-1', isActive: true, openingBalance: new Prisma.Decimal(0) }) },
    financeTransaction: {
      findMany: fn([]),
      findFirst: jest.fn<(...args: any[]) => any>(async (args: any) => (args?.orderBy ? null : (over.finance ?? null))),
      create: fn({}),
      update: fn({}),
      delete: fn({}),
      groupBy: fn(over.movements ?? []),
    },
    financeTransactionAttachment: { deleteMany: fn({}), create: fn({}) },
  };
  prisma.$transaction = jest.fn(async (callback: any) => callback(prisma));
  return { prisma, storage, useCase: new CostInUseCase(prisma as never, storage as never) };
}

describe('CostInUseCase', () => {
  it('reports received, remaining and status per termin plus a summary', async () => {
    const { useCase } = setup({
      termins: [
        termin('a1', 'ADENDUM', 1, '100000.00'),
        termin('t1', 'TERMIN', 1, '400000.00', ['400000.00']),
        termin('t2', 'TERMIN', 2, '600000.00', ['100000.00']),
      ],
      costIns: [
        {
          id: 'ci-1',
          category: 'TERMIN',
          transactionDate: new Date('2026-11-05T00:00:00Z'),
          description: 'DP',
          amount: '500000.00',
          proofFileName: 'a.pdf',
          proofFileUrl: '/uploads/t-1/a.pdf',
          proofFileType: 'application/pdf',
          createdAt: T0,
          createdBy: { id: 'u-pm', name: 'PM' },
          allocations: [
            { terminId: 't1', amount: '400000.00' },
            { terminId: 't2', amount: '100000.00' },
          ],
        },
      ],
    });
    const result = await useCase.overview(PM, 'p-1');
    expect(result.termins.map((row) => [row.label, row.received, row.remaining, row.status])).toEqual([
      ['Termin 1', '400000.00', '0.00', 'PAID'],
      ['Termin 2', '100000.00', '500000.00', 'PARTIAL'],
      ['Adendum 1', '0.00', '100000.00', 'UNPAID'],
    ]);
    expect(result.costIns[0].transactionDate).toBe('2026-11-05');
    expect(result.costIns[0].allocations.map((allocation) => allocation.label)).toEqual(['Termin 1', 'Termin 2']);
    expect(result.summary).toEqual({
      contractValue: '1100000.00',
      totalReceived: '500000.00',
      outstanding: { TERMIN: '500000.00', ADENDUM: '100000.00' },
      paidTermins: 1,
      terminCount: 3,
    });
  });

  it('scopes projects to the company and to members for non-managers', async () => {
    const { prisma, useCase } = setup();
    await useCase.overview(MEMBER, 'p-1');
    expect(prisma.costProject.findFirst.mock.calls[0][0].where).toEqual({ id: 'p-1', tenantId: 't-1', members: { some: { userId: 'u-x' } } });
  });

  it('returns not found for a project of another company or a non-member', async () => {
    const { useCase } = setup({ project: null });
    await expect(useCase.overview(PM, 'p-other')).rejects.toThrow('not found');
  });

  it('records a cost in against one termin of a termin-bound project', async () => {
    const { prisma, storage, useCase } = setup({ target: termin('t2', 'TERMIN', 2, '300000.00', ['100000.00']) });
    await useCase.create(PM, 'p-1', { ...INPUT, amount: 200000 }, PROOF);
    expect(storage.upload.mock.calls[0][0]).toMatch(/^t-1\/cost\/p-1\/cost-in\/\d+_bukti_transfer\.pdf$/);
    expect(prisma.costTermin.findFirst.mock.calls[0][0].where).toEqual({ id: 't2', projectId: 'p-1' });
    const data = prisma.costIn.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ projectId: 'p-1', category: 'TERMIN', amount: 200000, proofFileName: 'bukti transfer.pdf', createdById: 'u-pm' });
    expect(data.allocations).toEqual({ create: [{ terminId: 't2', amount: 200000 }] });
    expect(storage.remove).not.toHaveBeenCalled();
    const income = prisma.financeTransaction.create.mock.calls[0][0].data;
    expect(income).toMatchObject({
      tenantId: 't-1',
      number: 'TRX-202612-0001',
      type: 'INCOME',
      status: 'CONFIRMED',
      source: 'COST_IN',
      sourceId: 'ci-new',
      accountId: 'acc-1',
      projectId: 'p-1',
      confirmedById: 'u-pm',
    });
    expect(income.attachments.create[0]).toMatchObject({ fileName: 'bukti transfer.pdf', fileType: 'application/pdf' });
  });

  it('refuses an inactive receiving account and removes the uploaded file', async () => {
    const { prisma, storage, useCase } = setup({ target: termin('t2', 'TERMIN', 2, '300000.00', []) });
    prisma.financeAccount.findFirst.mockResolvedValue({ id: 'acc-1', isActive: false, openingBalance: '0' });
    await expect(useCase.create(PM, 'p-1', { ...INPUT, amount: 1 }, PROOF)).rejects.toThrow('rekening sudah nonaktif');
    expect(storage.remove).toHaveBeenCalledTimes(1);
  });

  it('syncs the linked income on update and creates one for an old cost in', async () => {
    const linked = setup({ target: termin('t2', 'TERMIN', 2, '300000.00', []), finance: { id: 'trx-1', accountId: 'acc-1', amount: '100000' } });
    await linked.useCase.update(PM, 'p-1', 'ci-1', { ...INPUT, amount: 150000 });
    expect(linked.prisma.financeTransaction.update.mock.calls[0][0]).toMatchObject({ where: { id: 'trx-1' }, data: { accountId: 'acc-1', projectId: 'p-1' } });
    expect(linked.prisma.financeTransaction.create).not.toHaveBeenCalled();

    const legacy = setup({ target: termin('t2', 'TERMIN', 2, '300000.00', []) });
    await legacy.useCase.update(PM, 'p-1', 'ci-1', { ...INPUT, amount: 150000 });
    const created = legacy.prisma.financeTransaction.create.mock.calls[0][0].data;
    expect(created).toMatchObject({ source: 'COST_IN', sourceId: 'ci-1', status: 'CONFIRMED' });
    expect(created.attachments.create[0].fileUrl).toBe('/uploads/a.pdf');
  });

  it('refuses to lower an income whose money was already spent', async () => {
    const { useCase } = setup({
      target: termin('t2', 'TERMIN', 2, '300000.00', []),
      finance: { id: 'trx-1', accountId: 'acc-1', amount: '100000' },
      movements: [{ accountId: 'acc-1', type: 'EXPENSE', _sum: { amount: new Prisma.Decimal(90000) } }],
    });
    await expect(useCase.update(PM, 'p-1', 'ci-1', { ...INPUT, amount: 50000 })).rejects.toThrow('saldo rekening tidak cukup');
  });

  it('rejects an amount above the termin remaining and removes the uploaded file', async () => {
    const { prisma, storage, useCase } = setup({ target: termin('t2', 'TERMIN', 2, '300000.00', ['100000.00']) });
    await expect(useCase.create(PM, 'p-1', { ...INPUT, amount: 200000.01 }, PROOF)).rejects.toThrow('Invalid amount: melebihi sisa tagihan termin 200000.00');
    expect(prisma.costIn.create).not.toHaveBeenCalled();
    expect(storage.remove).toHaveBeenCalledTimes(1);
  });

  it('requires a termin of the same project for termin-bound projects', async () => {
    const missing = setup({ target: null });
    await expect(missing.useCase.create(PM, 'p-1', { ...INPUT, amount: 1 }, PROOF)).rejects.toThrow('Termin not found');
    const empty = setup();
    await expect(empty.useCase.create(PM, 'p-1', { ...INPUT, terminId: null, amount: 1 }, PROOF)).rejects.toThrow('pilih termin');
    expect(empty.storage.remove).toHaveBeenCalledTimes(1);
  });

  it('records a flexible cost in straight to the project without termins', async () => {
    const { prisma, useCase } = setup({ project: { id: 'p-1', name: 'Gudang', budget: '1000000.00', isTerminByProgress: false } });
    await useCase.create(PM, 'p-1', { ...INPUT, terminId: null, amount: 5000000 }, PROOF);
    const data = prisma.costIn.create.mock.calls[0][0].data;
    expect(data.allocations).toBeUndefined();
    expect(prisma.costTermin.findFirst).not.toHaveBeenCalled();
    await expect(useCase.create(PM, 'p-1', { ...INPUT, terminId: 't2', amount: 1 }, PROOF)).rejects.toThrow('tidak memakai termin');
  });

  it('updates a cost in, excluding its own payment from the termin remaining', async () => {
    const { prisma, storage, useCase } = setup({ target: termin('t2', 'TERMIN', 2, '300000.00', []) });
    await useCase.update(PM, 'p-1', 'ci-1', { ...INPUT, amount: 300000 });
    expect(prisma.costTermin.findFirst.mock.calls[0][0].select.costInAllocations.where).toEqual({ costInId: { not: 'ci-1' } });
    expect(prisma.costInAllocation.deleteMany).toHaveBeenCalledWith({ where: { costInId: 'ci-1' } });
    const call = prisma.costIn.update.mock.calls[0][0];
    expect(call.where).toEqual({ id: 'ci-1' });
    expect(call.data.proofFileUrl).toBeUndefined();
    expect(call.data.allocations).toEqual({ create: [{ terminId: 't2', amount: 300000 }] });
    expect(storage.upload).not.toHaveBeenCalled();
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it('replaces the proof on update and removes the old file', async () => {
    const { prisma, storage, useCase } = setup({ target: termin('t2', 'TERMIN', 2, '300000.00', []) });
    await useCase.update(PM, 'p-1', 'ci-1', { ...INPUT, amount: 1 }, PROOF);
    expect(prisma.costIn.update.mock.calls[0][0].data.proofFileUrl).toMatch(/^\/uploads\/t-1\/cost\/p-1\/cost-in\//);
    expect(storage.remove).toHaveBeenCalledWith(['t-1/cost/p-1/cost-in/a.pdf']);
  });

  it('returns not found when updating a cost in of another project', async () => {
    const { prisma, storage, useCase } = setup({ costInRow: null });
    await expect(useCase.update(PM, 'p-1', 'ci-x', { ...INPUT, amount: 1 }, PROOF)).rejects.toThrow('not found');
    expect(storage.upload).not.toHaveBeenCalled();
    expect(prisma.costIn.update).not.toHaveBeenCalled();
  });

  it('forbids recording or deleting without cost.in.create', async () => {
    const { storage, useCase } = setup();
    await expect(useCase.create(MEMBER, 'p-1', { ...INPUT, amount: 1 }, PROOF)).rejects.toThrow('Unauthorized');
    await expect(useCase.update(MEMBER, 'p-1', 'ci-1', { ...INPUT, amount: 1 })).rejects.toThrow('Unauthorized');
    await expect(useCase.remove(MEMBER, 'p-1', 'ci-1')).rejects.toThrow('Unauthorized');
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('does not upload for a project outside the company', async () => {
    const { storage, useCase } = setup({ project: null });
    await expect(useCase.create(PM, 'p-other', { ...INPUT, amount: 1 }, PROOF)).rejects.toThrow('not found');
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('deletes a cost in together with its proof file', async () => {
    const { prisma, storage, useCase } = setup();
    await useCase.remove(PM, 'p-1', 'ci-1');
    expect(prisma.costIn.findFirst.mock.calls[0][0].where).toEqual({ id: 'ci-1', projectId: 'p-1' });
    expect(prisma.costIn.delete).toHaveBeenCalledWith({ where: { id: 'ci-1' } });
    expect(storage.remove).toHaveBeenCalledWith(['t-1/cost/p-1/cost-in/a.pdf']);
    expect(prisma.financeTransaction.delete).not.toHaveBeenCalled();
  });

  it('deletes the linked income together with the cost in', async () => {
    const { prisma, useCase } = setup({ finance: { id: 'trx-1', accountId: 'acc-1' } });
    await useCase.remove(PM, 'p-1', 'ci-1');
    expect(prisma.financeTransaction.delete).toHaveBeenCalledWith({ where: { id: 'trx-1' } });
  });

  it('returns not found when deleting a cost in of another project', async () => {
    const { prisma, useCase } = setup({ costInRow: null });
    await expect(useCase.remove(PM, 'p-1', 'ci-x')).rejects.toThrow('not found');
    expect(prisma.costIn.delete).not.toHaveBeenCalled();
  });
});

describe('cost in validation', () => {
  const NOW = new Date('2026-12-10T20:00:00Z'); // 11 Des 03:00 WIB
  const body = (over: Record<string, unknown> = {}) => ({ terminId: 't-9', transactionDate: '2026-12-11', description: ' Bayar ', amount: '1500000.50', accountId: 'acc-1', ...over });

  it('reads a multipart body and allows today in Jakarta', async () => {
    const { validateCostInInput } = await import('../src/presentation/validation/costIn.js');
    expect(validateCostInInput(body({ terminId: '' }), NOW).terminId).toBeNull();
    expect(validateCostInInput(body(), NOW)).toEqual({
      terminId: 't-9',
      transactionDate: new Date('2026-12-11T00:00:00Z'),
      description: 'Bayar',
      amount: 1500000.5,
      accountId: 'acc-1',
    });
    expect(() => validateCostInInput(body({ accountId: '' }), NOW)).toThrow();
  });

  it('rejects bad dates, future dates, amounts and fields', async () => {
    const { validateCostInInput } = await import('../src/presentation/validation/costIn.js');
    expect(() => validateCostInInput(body({ transactionDate: '2026-12-12' }), NOW)).toThrow('masa depan');
    expect(() => validateCostInInput(body({ transactionDate: '2026-02-30' }), NOW)).toThrow('Invalid transactionDate');
    expect(() => validateCostInInput(body({ amount: '0' }), NOW)).toThrow('lebih dari 0');
    expect(() => validateCostInInput(body({ amount: '1.005' }), NOW)).toThrow('Invalid amount');
    expect(() => validateCostInInput(body({ amount: '-5' }), NOW)).toThrow('Invalid amount');
    expect(() => validateCostInInput(body({ category: 'TERMIN' }), NOW)).toThrow('Unsupported field');
    expect(() => validateCostInInput(body({ description: '   ' }), NOW)).toThrow('cannot be empty');
    expect(() => validateCostInInput(body({ tenantId: 'x' }), NOW)).toThrow('Unsupported field');
  });

  it('requires a pdf or image proof', async () => {
    const { validateCostInProof, validateOptionalCostInProof } = await import('../src/presentation/validation/costIn.js');
    expect(() => validateCostInProof(undefined)).toThrow('proof is required');
    const file = (mimetype: string) => ({ originalname: 'a', mimetype, buffer: Buffer.from('x') }) as Express.Multer.File;
    expect(() => validateCostInProof(file('application/msword'))).toThrow('Invalid proof');
    expect(validateCostInProof(file('image/webp')).mimetype).toBe('image/webp');
    expect(validateOptionalCostInProof(undefined)).toBeUndefined();
  });
});
