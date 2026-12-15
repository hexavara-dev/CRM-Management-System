import { jest } from '@jest/globals';
import { FinanceExpenseCategoryUseCase } from '../src/usecases/finance/FinanceExpenseCategoryUseCase.js';
import { validateFinanceExpenseCategoryInput, validateFinanceExpenseCategoryQuery } from '../src/presentation/validation/financeExpenseCategory.js';

type Mock = jest.Mock<(...args: any[]) => any>;
const fn = (value?: unknown): Mock => jest.fn<(...args: any[]) => any>().mockResolvedValue(value);

function setup(over: { existing?: unknown; duplicate?: unknown } = {}) {
  const prisma: any = {
    financeExpenseCategory: {
      findMany: fn([]),
      count: fn(0),
      findFirst: jest.fn(async ({ where }: any) => ('code' in where ? (over.duplicate ?? null) : 'existing' in over ? over.existing : { id: where.id })),
      create: jest.fn(async ({ data }: any) => ({ id: 'c-1', ...data })),
      update: jest.fn(async ({ data }: any) => ({ id: 'c-1', ...data })),
      delete: fn({}),
    },
  };
  return { prisma, useCase: new FinanceExpenseCategoryUseCase(prisma) };
}

describe('FinanceExpenseCategoryUseCase', () => {
  it('lists categories scoped to the tenant with search and status filter', async () => {
    const { prisma, useCase } = setup();
    await useCase.list('t-1', { page: 1, limit: 10, search: 'oper', isActive: false });
    const where = prisma.financeExpenseCategory.findMany.mock.calls[0][0].where;
    expect(where).toMatchObject({ tenantId: 't-1', isActive: false });
    expect(where.OR).toHaveLength(3);
  });

  it('creates within the tenant and rejects duplicate codes', async () => {
    const { prisma, useCase } = setup();
    await useCase.create('t-1', { code: '11920', name: 'Operasional Kendaraan' });
    expect(prisma.financeExpenseCategory.create.mock.calls[0][0].data).toEqual({
      tenantId: 't-1',
      code: '11920',
      name: 'Operasional Kendaraan',
      description: null,
      isActive: true,
    });
    await expect(setup({ duplicate: { id: 'x' } }).useCase.create('t-1', { code: '11920', name: 'X' })).rejects.toThrow(/sudah dipakai/);
  });

  it('updates and deletes only categories of the tenant', async () => {
    const { prisma, useCase } = setup();
    await useCase.update('t-1', 'c-1', { isActive: false });
    expect(prisma.financeExpenseCategory.update.mock.calls[0][0]).toMatchObject({ where: { id: 'c-1' }, data: { isActive: false } });
    await expect(setup({ existing: null }).useCase.update('t-1', 'zz', { name: 'X' })).rejects.toThrow(/not found/);
    await expect(setup({ existing: null }).useCase.remove('t-1', 'zz')).rejects.toThrow(/not found/);
  });
});

describe('finance expense category validation', () => {
  it('trims text, nulls empty description, and rejects bad input', () => {
    expect(validateFinanceExpenseCategoryInput({ code: ' K-01 ', name: ' Operasional ', description: '' })).toEqual({ code: 'K-01', name: 'Operasional', description: null });
    expect(() => validateFinanceExpenseCategoryInput({ code: 'a b', name: 'X' })).toThrow(/Invalid code/);
    expect(() => validateFinanceExpenseCategoryInput({ code: 'A', name: '  ' })).toThrow();
    expect(() => validateFinanceExpenseCategoryInput({ code: 'A', name: 'X', tenantId: 't-2' })).toThrow(/Unsupported field/);
    expect(validateFinanceExpenseCategoryQuery({ isActive: 'true' })).toMatchObject({ isActive: true, page: 1 });
    expect(() => validateFinanceExpenseCategoryQuery({ isActive: 'x' })).toThrow();
  });
});
