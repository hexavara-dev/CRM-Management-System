import { jest } from '@jest/globals';
import { CostInUseCase, type CostInActor } from '../src/usecases/cost/CostInUseCase.js';

type Mock = jest.Mock<(...args: any[]) => any>;
const fn = (value?: unknown): Mock => jest.fn<(...args: any[]) => any>().mockResolvedValue(value);

const PM: CostInActor = { tenantId: 't-1', userId: 'u-pm', seeAll: true, canCreate: true };
const MEMBER: CostInActor = { tenantId: 't-1', userId: 'u-x', seeAll: false, canCreate: false };
const T0 = new Date('2026-01-01T00:00:00Z');
const PROOF = { originalname: 'bukti transfer.pdf', mimetype: 'application/pdf', buffer: Buffer.from('x') };
const INPUT = { category: 'TERMIN' as const, transactionDate: new Date('2026-12-01'), description: 'Bayar termin', amount: 0 };

const termin = (id: string, category: 'TERMIN' | 'ADENDUM', sequence: number, nominal: string, paid: string[] = []) => ({
  id,
  category,
  sequence,
  nominal,
  costInAllocations: paid.map((amount) => ({ amount })),
});

function setup(over: { project?: unknown; termins?: unknown[]; costIns?: unknown[]; costInRow?: unknown } = {}) {
  const project = 'project' in over ? over.project : { id: 'p-1', name: 'Gudang', budget: '1000000.00' };
  const storage = {
    upload: fn({}),
    getPublicUrl: jest.fn((path: string) => ({ publicUrl: `/uploads/${path}` })),
    getFilePathFromPublicUrl: jest.fn((url: string) => url.replace('/uploads/', '')),
    remove: fn({}),
  };
  const prisma: any = {
    costProject: { findFirst: fn(project) },
    costTermin: { findMany: fn(over.termins ?? []) },
    costIn: {
      findMany: fn(over.costIns ?? []),
      findFirst: fn('costInRow' in over ? over.costInRow : { id: 'ci-1', proofFileUrl: '/uploads/t-1/cost/p-1/cost-in/a.pdf' }),
      create: fn({}),
      delete: fn({}),
    },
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

  it('splits the amount over unpaid termins of the category in order', async () => {
    const { prisma, storage, useCase } = setup({
      termins: [
        termin('t1', 'TERMIN', 1, '400000.00', ['400000.00']),
        termin('t2', 'TERMIN', 2, '300000.00', ['100000.00']),
        termin('t3', 'TERMIN', 3, '300000.00'),
        termin('a1', 'ADENDUM', 1, '100000.00'),
      ],
    });
    await useCase.create(PM, 'p-1', { ...INPUT, amount: 250000 }, PROOF);
    expect(storage.upload.mock.calls[0][0]).toMatch(/^t-1\/cost\/p-1\/cost-in\/\d+_bukti_transfer\.pdf$/);
    const data = prisma.costIn.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ projectId: 'p-1', amount: 250000, proofFileName: 'bukti transfer.pdf', createdById: 'u-pm' });
    expect(data.proofFileUrl).toMatch(/^\/uploads\/t-1\/cost\/p-1\/cost-in\//);
    expect(data.allocations.create.map((part: any) => [part.terminId, part.amount.toFixed(2)])).toEqual([
      ['t2', '200000.00'],
      ['t3', '50000.00'],
    ]);
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it('rejects an amount above the outstanding total and removes the uploaded file', async () => {
    const { prisma, storage, useCase } = setup({ termins: [termin('t1', 'TERMIN', 1, '300000.00', ['100000.00'])] });
    await expect(useCase.create(PM, 'p-1', { ...INPUT, amount: 200000.01 }, PROOF)).rejects.toThrow('Invalid amount: melebihi sisa tagihan termin 200000.00');
    expect(prisma.costIn.create).not.toHaveBeenCalled();
    expect(storage.remove).toHaveBeenCalledTimes(1);
  });

  it('rejects a category without termins', async () => {
    const { storage, useCase } = setup({ termins: [termin('t1', 'TERMIN', 1, '300000.00')] });
    await expect(useCase.create(PM, 'p-1', { ...INPUT, category: 'ADENDUM', amount: 1 }, PROOF)).rejects.toThrow('Conflict');
    expect(storage.remove).toHaveBeenCalledTimes(1);
  });

  it('forbids recording or deleting without cost.in.create', async () => {
    const { storage, useCase } = setup();
    await expect(useCase.create(MEMBER, 'p-1', { ...INPUT, amount: 1 }, PROOF)).rejects.toThrow('Unauthorized');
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
  });

  it('returns not found when deleting a cost in of another project', async () => {
    const { prisma, useCase } = setup({ costInRow: null });
    await expect(useCase.remove(PM, 'p-1', 'ci-x')).rejects.toThrow('not found');
    expect(prisma.costIn.delete).not.toHaveBeenCalled();
  });
});

describe('cost in validation', () => {
  const NOW = new Date('2026-12-10T20:00:00Z'); // 11 Des 03:00 WIB
  const body = (over: Record<string, unknown> = {}) => ({ category: 'TERMIN', transactionDate: '2026-12-11', description: ' Bayar ', amount: '1500000.50', ...over });

  it('reads a multipart body and allows today in Jakarta', async () => {
    const { validateCostInInput } = await import('../src/presentation/validation/costIn.js');
    expect(validateCostInInput(body(), NOW)).toEqual({
      category: 'TERMIN',
      transactionDate: new Date('2026-12-11T00:00:00Z'),
      description: 'Bayar',
      amount: 1500000.5,
    });
  });

  it('rejects bad dates, future dates, amounts and fields', async () => {
    const { validateCostInInput } = await import('../src/presentation/validation/costIn.js');
    expect(() => validateCostInInput(body({ transactionDate: '2026-12-12' }), NOW)).toThrow('masa depan');
    expect(() => validateCostInInput(body({ transactionDate: '2026-02-30' }), NOW)).toThrow('Invalid transactionDate');
    expect(() => validateCostInInput(body({ amount: '0' }), NOW)).toThrow('lebih dari 0');
    expect(() => validateCostInInput(body({ amount: '1.005' }), NOW)).toThrow('Invalid amount');
    expect(() => validateCostInInput(body({ amount: '-5' }), NOW)).toThrow('Invalid amount');
    expect(() => validateCostInInput(body({ category: 'LAIN' }), NOW)).toThrow('must be one of');
    expect(() => validateCostInInput(body({ description: '   ' }), NOW)).toThrow('cannot be empty');
    expect(() => validateCostInInput(body({ tenantId: 'x' }), NOW)).toThrow('Unsupported field');
  });

  it('requires a pdf or image proof', async () => {
    const { validateCostInProof } = await import('../src/presentation/validation/costIn.js');
    expect(() => validateCostInProof(undefined)).toThrow('proof is required');
    const file = (mimetype: string) => ({ originalname: 'a', mimetype, buffer: Buffer.from('x') }) as Express.Multer.File;
    expect(() => validateCostInProof(file('application/msword'))).toThrow('Invalid proof');
    expect(validateCostInProof(file('image/webp')).mimetype).toBe('image/webp');
  });
});
