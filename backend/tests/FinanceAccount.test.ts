import { jest } from '@jest/globals';
import { Prisma } from '@prisma/client';
import { FinanceAccountUseCase } from '../src/usecases/finance/FinanceAccountUseCase.js';
import { validateFinanceAccountInput, validateFinanceAccountQuery } from '../src/presentation/validation/financeAccount.js';

type Mock = jest.Mock<(...args: any[]) => any>;
const fn = (value?: unknown): Mock => jest.fn<(...args: any[]) => any>().mockResolvedValue(value);

const row = (over: Record<string, unknown> = {}) => ({
  id: 'a-1',
  code: '11920',
  name: 'Kas Kecil',
  type: 'KAS',
  accountNumber: null,
  ownerName: 'Operasional Kantor',
  openingBalance: new Prisma.Decimal('1000000'),
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
  project: null,
  ...over,
});

function setup(over: { existing?: unknown; duplicate?: unknown; project?: unknown; groups?: (args: any) => unknown[] } = {}) {
  const prisma: any = {
    financeAccount: {
      findMany: fn([row()]),
      count: fn(1),
      findFirst: jest.fn(async ({ where }: any) =>
        'code' in where ? (over.duplicate ?? null) : ('existing' in over ? over.existing : { id: where.id, type: 'BANK', accountNumber: '123', openingBalance: new Prisma.Decimal('1000000'), projectId: null }),
      ),
      create: jest.fn(async ({ data }: any) => row({ ...data, openingBalance: data.openingBalance })),
      update: jest.fn(async ({ data }: any) => row(data)),
      delete: fn({}),
    },
    costProject: { findFirst: fn('project' in over ? over.project : { id: 'p-1' }) },
    financeTransaction: { groupBy: jest.fn(async (args: any) => over.groups?.(args) ?? []) },
  };
  return { prisma, useCase: new FinanceAccountUseCase(prisma) };
}

describe('FinanceAccountUseCase', () => {
  it('lists accounts scoped to the tenant with filters and current balance', async () => {
    const { prisma, useCase } = setup();
    const result = await useCase.list('t-1', { page: 2, limit: 10, search: 'kas', type: 'KAS', isActive: true, projectId: 'p-1' });
    const args = prisma.financeAccount.findMany.mock.calls[0][0];
    expect(args.where).toMatchObject({ tenantId: 't-1', type: 'KAS', isActive: true, projectId: 'p-1' });
    expect(args.where.OR).toHaveLength(4);
    expect(args.skip).toBe(10);
    expect(result.data[0]).toMatchObject({ openingBalance: '1000000.00', currentBalance: '1000000.00' });
    expect(result.meta).toEqual({ total: 1, page: 2, limit: 10, totalPages: 1 });
  });

  it('creates a cash account without account number and validates project ownership', async () => {
    const { prisma, useCase } = setup();
    await useCase.create('t-1', { code: 'K1', name: 'Kas', type: 'KAS', accountNumber: '999', ownerName: 'Kantor', openingBalance: 500, projectId: 'p-1' });
    const data = prisma.financeAccount.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ tenantId: 't-1', accountNumber: null, projectId: 'p-1', isActive: true });
    expect(prisma.costProject.findFirst).toHaveBeenCalledWith({ where: { id: 'p-1', tenantId: 't-1' }, select: { id: true } });
  });

  it('rejects bank accounts without number, duplicate codes, and foreign projects', async () => {
    await expect(setup().useCase.create('t-1', { code: 'B1', name: 'BNI', type: 'BANK', ownerName: 'PT' })).rejects.toThrow(/nomor rekening wajib/);
    await expect(setup({ duplicate: { id: 'x' } }).useCase.create('t-1', { code: 'B1', name: 'BNI', type: 'KAS', ownerName: 'PT' })).rejects.toThrow(/sudah dipakai/);
    await expect(setup({ project: null }).useCase.create('t-1', { code: 'B1', name: 'BNI', type: 'KAS', ownerName: 'PT', projectId: 'p-x' })).rejects.toThrow(/Proyek not found/);
  });

  it('updates within the tenant, clears account number when switching to cash, and 404s otherwise', async () => {
    const { prisma, useCase } = setup();
    await useCase.update('t-1', 'a-1', { type: 'KAS' });
    expect(prisma.financeAccount.update.mock.calls[0][0].data).toMatchObject({ type: 'KAS', accountNumber: null });
    await useCase.update('t-1', 'a-1', { isActive: false });
    expect(prisma.financeAccount.update.mock.calls[1][0].data).toEqual({ isActive: false });
    await expect(useCase.update('t-1', 'a-1', { accountNumber: null })).rejects.toThrow(/nomor rekening wajib/);
    await expect(setup({ existing: null }).useCase.update('t-1', 'zz', { name: 'X' })).rejects.toThrow(/Rekening not found/);
    await expect(setup({ existing: null }).useCase.remove('t-1', 'zz')).rejects.toThrow(/Rekening not found/);
  });

  it('adds confirmed movements to the current balance and locks used accounts', async () => {
    // a-1: masuk 500rb, keluar 200rb, transfer keluar 100rb, transfer masuk 50rb.
    const groups = (args: any) => {
      if (args._count) return args.by[0] === 'accountId' ? [{ accountId: 'a-1', _count: { _all: 3 } }] : [];
      return args.by.includes('type')
        ? [
            { accountId: 'a-1', type: 'INCOME', _sum: { amount: new Prisma.Decimal('500000') } },
            { accountId: 'a-1', type: 'EXPENSE', _sum: { amount: new Prisma.Decimal('200000') } },
            { accountId: 'a-1', type: 'TRANSFER', _sum: { amount: new Prisma.Decimal('100000') } },
          ]
        : [{ targetAccountId: 'a-1', _sum: { amount: new Prisma.Decimal('50000') } }];
    };
    const { useCase } = setup({ groups });
    const result = await useCase.list('t-1', { page: 1, limit: 10 });
    expect(result.data[0]).toMatchObject({ openingBalance: '1000000.00', currentBalance: '1250000.00', hasTransactions: true });
    await expect(useCase.remove('t-1', 'a-1')).rejects.toThrow(/sudah dipakai 3 transaksi/);
    await expect(useCase.update('t-1', 'a-1', { openingBalance: 5 })).rejects.toThrow(/Saldo awal tidak bisa diubah/);
    await expect(useCase.update('t-1', 'a-1', { projectId: 'p-1' })).rejects.toThrow(/Proyek tidak bisa diubah/);
    await expect(useCase.update('t-1', 'a-1', { openingBalance: 1000000, projectId: null, name: 'X' })).resolves.toBeDefined();
  });
});

describe('finance account validation', () => {
  it('trims text, nulls empty optionals, and rejects bad values', () => {
    expect(validateFinanceAccountInput({ code: ' 11920 ', name: 'Kas', type: 'KAS', ownerName: 'A', accountNumber: '', projectId: '' })).toEqual({
      code: '11920',
      name: 'Kas',
      type: 'KAS',
      ownerName: 'A',
      accountNumber: null,
      projectId: null,
    });
    expect(() => validateFinanceAccountInput({ code: 'a b', name: 'Kas', type: 'KAS', ownerName: 'A' })).toThrow(/Invalid code/);
    expect(() => validateFinanceAccountInput({ code: 'A', name: 'Kas', type: 'GIRO', ownerName: 'A' })).toThrow();
    expect(() => validateFinanceAccountInput({ code: 'A', name: 'Kas', type: 'BANK', ownerName: 'A', accountNumber: 'abc' })).toThrow(/Invalid accountNumber/);
    expect(() => validateFinanceAccountInput({ code: 'A', name: 'Kas', type: 'KAS', ownerName: 'A', openingBalance: 1.005 })).toThrow(/2 angka/);
    expect(() => validateFinanceAccountInput({ code: 'A', name: 'Kas', type: 'KAS', ownerName: 'A', tenantId: 't-2' })).toThrow(/Unsupported field/);
    expect(validateFinanceAccountInput({ isActive: false }, true)).toEqual({ isActive: false });
    expect(validateFinanceAccountQuery({ type: 'BANK', isActive: 'false' })).toMatchObject({ type: 'BANK', isActive: false, page: 1 });
    expect(() => validateFinanceAccountQuery({ type: 'X' })).toThrow(/type must be/);
  });
});
