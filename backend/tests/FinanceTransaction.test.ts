import { jest } from '@jest/globals';
import { Prisma } from '@prisma/client';
import { FinanceTransactionUseCase, type FinanceTransactionActor, type FinanceTransactionInput } from '../src/usecases/finance/FinanceTransactionUseCase.js';
import { validateFinanceTransactionFiles, validateFinanceTransactionInput, validateFinanceTransactionQuery } from '../src/presentation/validation/financeTransaction.js';

type Mock = jest.Mock<(...args: any[]) => any>;
const fn = (value?: unknown): Mock => jest.fn<(...args: any[]) => any>().mockResolvedValue(value);

const ADMIN: FinanceTransactionActor = { tenantId: 't-1', userId: 'u-1', canManage: true };
const OTHER: FinanceTransactionActor = { tenantId: 't-1', userId: 'u-2', canManage: true };
const VIEWER: FinanceTransactionActor = { tenantId: 't-1', userId: 'u-3', canManage: false };
const FILE = { originalname: 'bukti.pdf', mimetype: 'application/pdf', size: 10, buffer: Buffer.from('x') };
const D = (value: string) => new Prisma.Decimal(value);

const input = (over: Partial<FinanceTransactionInput> = {}): FinanceTransactionInput => ({
  type: 'EXPENSE',
  accountId: 'a-1',
  targetAccountId: null,
  categoryId: 'c-1',
  projectId: null,
  transactionDate: new Date('2026-12-08T00:00:00Z'),
  amount: 300000,
  description: 'Stok Bahan Baku',
  ...over,
});

const row = (over: Record<string, unknown> = {}) => ({
  id: 'x-1',
  number: 'TRX-202612-0001',
  type: 'EXPENSE',
  status: 'PENDING',
  source: 'MANUAL',
  sourceId: null,
  transactionDate: new Date('2026-12-08T00:00:00Z'),
  amount: D('300000'),
  description: 'Stok',
  rejectionReason: null,
  createdById: 'u-1',
  createdAt: new Date(),
  confirmedAt: null,
  account: { id: 'a-1', code: 'K1', name: 'Kas' },
  targetAccount: null,
  category: { id: 'c-1', code: 'C1', name: 'Bahan' },
  project: null,
  createdBy: { name: 'A', email: 'a@x.id' },
  confirmedBy: null,
  attachments: [],
  ...over,
});

function setup(over: { balance?: string; existing?: Record<string, unknown> | null; lastNumber?: string | null; accountActive?: boolean } = {}) {
  const storage = {
    upload: fn(undefined),
    getPublicUrl: jest.fn((path: string) => ({ publicUrl: `http://x/uploads/${path}` })),
    getFilePathFromPublicUrl: jest.fn((url: string) => url.replace('http://x/uploads/', '')),
    remove: fn(undefined),
  };
  const existing = over.existing === undefined ? row() : over.existing;
  const prisma: any = {
    financeAccount: {
      findFirst: jest.fn(async ({ select }: any) => (select.openingBalance ? { id: 'a-1', openingBalance: D(over.balance ?? '1000000') } : { isActive: over.accountActive ?? true })),
      findMany: fn([{ id: 'a-1', openingBalance: D('1000000') }]),
    },
    financeExpenseCategory: { findFirst: fn({ isActive: true }) },
    costProject: { findFirst: fn({ id: 'p-1' }) },
    financeTransaction: {
      groupBy: fn([]),
      findMany: fn([row()]),
      count: fn(1),
      findFirst: jest.fn(async ({ where, select }: any) => {
        if (where.number) return over.lastNumber ? { number: over.lastNumber } : null;
        if (select?.attachments || select?.number) return existing ? row(existing) : null;
        return existing;
      }),
      create: fn({ id: 'x-1' }),
      update: fn({}),
      delete: fn({}),
    },
    financeTransactionAttachment: { findMany: fn([{ fileUrl: 'http://x/uploads/old.pdf' }]), deleteMany: fn({}), createMany: fn({}) },
  };
  prisma.$transaction = jest.fn(async (callback: any) => callback(prisma));
  return { prisma, storage, useCase: new FinanceTransactionUseCase(prisma, storage as never) };
}

describe('FinanceTransactionUseCase', () => {
  it('creates a pending manual expense with the next monthly number and attachments', async () => {
    const { prisma, storage, useCase } = setup({ lastNumber: 'TRX-202612-0007' });
    const result = await useCase.create(ADMIN, input(), [FILE, FILE]);
    const data = prisma.financeTransaction.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ tenantId: 't-1', number: 'TRX-202612-0008', type: 'EXPENSE', createdById: 'u-1', categoryId: 'c-1' });
    expect(data.status).toBeUndefined();
    expect(data.attachments.create).toHaveLength(2);
    expect(storage.upload).toHaveBeenCalledTimes(2);
    expect(storage.upload.mock.calls[0][0]).toMatch(/^t-1\/finance\/transactions\//);
    expect(result).toMatchObject({ status: 'PENDING', canEdit: true, canConfirm: true, reference: null });
  });

  it('enforces the rules per transaction type', async () => {
    await expect(setup().useCase.create(ADMIN, input({ categoryId: null }), [FILE])).rejects.toThrow(/categoryId is required/);
    await expect(setup().useCase.create(ADMIN, input({ type: 'INCOME' }), [FILE])).rejects.toThrow(/kategori hanya untuk pengeluaran/);
    await expect(setup().useCase.create(ADMIN, input({ type: 'TRANSFER', categoryId: null }), [FILE])).rejects.toThrow(/targetAccountId is required/);
    await expect(setup().useCase.create(ADMIN, input({ type: 'TRANSFER', categoryId: null, targetAccountId: 'a-1' }), [FILE])).rejects.toThrow(/harus berbeda/);
    await expect(setup({ accountActive: false }).useCase.create(ADMIN, input(), [FILE])).rejects.toThrow(/nonaktif/);
    await expect(setup().useCase.create(ADMIN, input(), [])).rejects.toThrow(/attachments is required/);
    await expect(setup().useCase.create(VIEWER, input(), [FILE])).rejects.toThrow(/Unauthorized/);
  });

  it('rejects outflows above the confirmed balance but allows income', async () => {
    const { storage, useCase } = setup({ balance: '100000' });
    await expect(useCase.create(ADMIN, input(), [FILE])).rejects.toThrow(/saldo rekening tidak cukup/);
    expect(storage.upload).not.toHaveBeenCalled();
    await expect(setup({ balance: '0' }).useCase.create(ADMIN, input({ type: 'INCOME', categoryId: null }), [FILE])).resolves.toBeDefined();
  });

  it('confirms and rejects only pending transactions', async () => {
    const { prisma, useCase } = setup();
    await useCase.confirm(ADMIN, 'x-1');
    expect(prisma.financeTransaction.update.mock.calls[0][0].data).toMatchObject({ status: 'CONFIRMED', confirmedById: 'u-1' });
    await expect(setup({ balance: '1000' }).useCase.confirm(ADMIN, 'x-1')).rejects.toThrow(/saldo rekening tidak cukup/);
    await expect(setup({ existing: row({ status: 'CONFIRMED' }) }).useCase.confirm(ADMIN, 'x-1')).rejects.toThrow(/menunggu konfirmasi/);
    const rejected = setup();
    await rejected.useCase.reject(ADMIN, 'x-1', 'Nominal salah');
    expect(rejected.prisma.financeTransaction.update.mock.calls[0][0].data).toMatchObject({ status: 'REJECTED', rejectionReason: 'Nominal salah' });
    await expect(setup({ existing: null }).useCase.confirm(ADMIN, 'zz')).rejects.toThrow(/not found/);
  });

  it('lets only the creator edit or delete unconfirmed manual transactions', async () => {
    const { prisma, storage, useCase } = setup({ existing: row({ status: 'REJECTED' }) });
    await useCase.update(ADMIN, 'x-1', input({ amount: 200000 }), [FILE]);
    expect(prisma.financeTransaction.update.mock.calls[0][0].data).toMatchObject({ status: 'PENDING', rejectionReason: null });
    expect(prisma.financeTransactionAttachment.createMany).toHaveBeenCalled();
    expect(storage.remove).toHaveBeenCalledWith(['old.pdf']);
    await expect(setup().useCase.update(OTHER, 'x-1', input(), [])).rejects.toThrow(/hanya pembuat/);
    await expect(setup({ existing: row({ status: 'CONFIRMED' }) }).useCase.remove(ADMIN, 'x-1')).rejects.toThrow(/sudah dikonfirmasi/);
    await expect(setup({ existing: row({ source: 'COST_OUT' }) }).useCase.remove(ADMIN, 'x-1')).rejects.toThrow(/modul asalnya/);
    await expect(setup().useCase.update(ADMIN, 'x-1', input({ type: 'INCOME', categoryId: null }), [])).rejects.toThrow(/tidak bisa diubah/);
    const removed = setup();
    await removed.useCase.remove(ADMIN, 'x-1');
    expect(removed.prisma.financeTransaction.delete).toHaveBeenCalledWith({ where: { id: 'x-1' } });
  });

  it('lists with filters, confirmed-only summary, and the active balance', async () => {
    const { prisma, useCase } = setup();
    prisma.financeTransaction.groupBy.mockImplementation(async (args: any) =>
      args.by.includes('type') && args._count ? [{ type: 'EXPENSE', _sum: { amount: D('300000') }, _count: { _all: 2 } }] : [],
    );
    const result = await useCase.list(ADMIN, { page: 1, limit: 10, type: 'EXPENSE', scope: 'company', from: new Date('2026-01-01'), to: new Date('2026-12-31') });
    const where = prisma.financeTransaction.findMany.mock.calls[0][0].where;
    expect(where).toMatchObject({ tenantId: 't-1', type: 'EXPENSE', projectId: null });
    expect(where.transactionDate.gte).toEqual(new Date('2026-01-01'));
    expect(result.summary).toEqual({
      income: { total: '0.00', count: 0 },
      expense: { total: '300000.00', count: 2 },
      transfer: { total: '0.00', count: 0 },
      balance: '1000000.00',
    });
  });
});

describe('finance transaction validation', () => {
  const now = new Date('2026-12-11T05:00:00Z');
  it('parses multipart fields and rejects bad values', () => {
    expect(validateFinanceTransactionInput({ type: 'EXPENSE', accountId: 'a-1', categoryId: 'c-1', projectId: '', transactionDate: '2026-12-08', amount: '300000.50', description: ' Stok ' }, now)).toMatchObject({
      amount: 300000.5,
      projectId: null,
      targetAccountId: null,
      description: 'Stok',
    });
    const base = { type: 'EXPENSE', accountId: 'a-1', transactionDate: '2026-12-08', amount: '1' };
    expect(() => validateFinanceTransactionInput({ ...base, amount: '0' }, now)).toThrow(/lebih dari 0/);
    expect(() => validateFinanceTransactionInput({ ...base, amount: '1.005' }, now)).toThrow(/Invalid amount/);
    expect(() => validateFinanceTransactionInput({ ...base, transactionDate: '2026-12-31' }, now)).toThrow(/masa depan/);
    expect(() => validateFinanceTransactionInput({ ...base, type: 'GIFT' }, now)).toThrow();
    expect(() => validateFinanceTransactionInput({ ...base, tenantId: 't-2' }, now)).toThrow(/Unsupported field/);
    expect(() => validateFinanceTransactionFiles([], true)).toThrow(/attachments is required/);
    expect(() => validateFinanceTransactionFiles([{ mimetype: 'text/html' } as never], false)).toThrow(/PDF, JPG/);
    expect(validateFinanceTransactionQuery({ type: 'TRANSFER', scope: 'project', from: '2026-01-01', to: '2026-12-31' })).toMatchObject({ type: 'TRANSFER', scope: 'project' });
    expect(() => validateFinanceTransactionQuery({ from: '2026-12-31', to: '2026-01-01' })).toThrow(/Invalid period/);
  });
});
