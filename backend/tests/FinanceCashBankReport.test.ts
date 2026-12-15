import { jest } from '@jest/globals';
import { Prisma } from '@prisma/client';
import { FinanceCashBankReportUseCase, type FinanceCashBankReportFilters } from '../src/usecases/finance/FinanceCashBankReportUseCase.js';
import { validateFinanceCashBankReportQuery } from '../src/presentation/validation/financeCashBankReport.js';
import { validateFinanceTransactionQuery } from '../src/presentation/validation/financeTransaction.js';

const D = (value: string) => new Prisma.Decimal(value);
const FROM = new Date('2026-12-01T00:00:00Z');
const TO = new Date('2026-12-31T00:00:00Z');

type Trx = { accountId: string; targetAccountId?: string; type: 'INCOME' | 'EXPENSE' | 'TRANSFER'; status?: string; date: string; amount: string; categoryId?: string | null };

/** Prisma palsu: groupBy/aggregate dihitung dari daftar transaksi agar filter benar-benar diuji. */
function fakePrisma(trx: Trx[], accounts = [
  { id: 'a-1', code: 'K1', name: 'Kas', isActive: true, openingBalance: D('1000') },
  { id: 'a-2', code: 'B1', name: 'Bank', isActive: true, openingBalance: D('5000') },
  { id: 'a-3', code: 'X1', name: 'Lama', isActive: false, openingBalance: D('0') },
]) {
  const matchDate = (cond: any, date: Date) => !cond || ((!cond.lt || date < cond.lt) && (!cond.gte || date >= cond.gte) && (!cond.lte || date <= cond.lte));
  const matchIn = (cond: any, value: unknown) => cond === undefined || (typeof cond === 'object' && cond !== null ? cond.in.includes(value) : cond === value);
  const rows = (where: any) =>
    trx.filter((t) =>
      where.tenantId === 't-1' &&
      (t.status ?? 'CONFIRMED') === where.status &&
      matchDate(where.transactionDate, new Date(`${t.date}T00:00:00Z`)) &&
      matchIn(where.accountId, t.accountId) &&
      matchIn(where.targetAccountId, t.targetAccountId) &&
      (where.type === undefined || where.type === t.type) &&
      (where.categoryId === undefined || where.categoryId === (t.categoryId ?? null)),
    );
  const group = (list: Trx[], by: string[]) => {
    const map = new Map<string, any>();
    for (const t of list) {
      const keyObj: any = {};
      for (const field of by) keyObj[field] = (t as any)[field] ?? null;
      const key = JSON.stringify(keyObj);
      const item = map.get(key) ?? { ...keyObj, _sum: { amount: D('0') }, _count: { _all: 0 } };
      item._sum.amount = item._sum.amount.plus(D(t.amount));
      item._count._all += 1;
      map.set(key, item);
    }
    return [...map.values()];
  };
  const prisma: any = {
    financeAccount: {
      findFirst: jest.fn(async ({ where }: any) => (where.tenantId === 't-1' && accounts.some((a) => a.id === where.id) ? { id: where.id } : null)),
      findMany: jest.fn(async ({ where }: any) => accounts.filter((a) => !where.id || a.id === where.id)),
    },
    financeExpenseCategory: {
      findFirst: jest.fn(async ({ where }: any) => (where.id === 'c-1' ? { id: 'c-1' } : null)),
      findMany: jest.fn(async () => [{ id: 'c-1', code: 'OPS', name: 'Operasional' }]),
    },
    financeTransaction: {
      groupBy: jest.fn(async ({ by, where }: any) => group(rows(where), by)),
      aggregate: jest.fn(async ({ where }: any) => {
        const list = rows(where);
        return { _sum: { amount: list.length ? list.reduce((s, t) => s.plus(D(t.amount)), D('0')) : null } };
      }),
    },
  };
  return new FinanceCashBankReportUseCase(prisma);
}

const filters = (over: Partial<FinanceCashBankReportFilters> = {}): FinanceCashBankReportFilters => ({ from: FROM, to: TO, ...over });

const DATA: Trx[] = [
  { accountId: 'a-1', type: 'INCOME', date: '2026-11-20', amount: '500' },
  { accountId: 'a-1', type: 'INCOME', date: '2026-12-02', amount: '300', categoryId: null },
  { accountId: 'a-1', type: 'EXPENSE', date: '2026-12-03', amount: '100', categoryId: 'c-1' },
  { accountId: 'a-2', type: 'EXPENSE', date: '2026-12-04', amount: '40', categoryId: null },
  { accountId: 'a-2', targetAccountId: 'a-1', type: 'TRANSFER', date: '2026-12-05', amount: '200' },
  { accountId: 'a-1', type: 'EXPENSE', date: '2026-12-06', amount: '999', status: 'PENDING', categoryId: 'c-1' },
];

describe('FinanceCashBankReportUseCase', () => {
  it('semua rekening: transfer netral di ringkasan, tetap dihitung per rekening', async () => {
    const result = await fakePrisma(DATA).report('t-1', filters());
    expect(result.summary).toEqual({ totalIn: '300.00', totalOut: '140.00', net: '160.00' });
    expect(result.accounts.map((a) => [a.code, a.openingBalance, a.totalIn, a.totalOut, a.closingBalance])).toEqual([
      ['K1', '1500.00', '500.00', '100.00', '1900.00'],
      ['B1', '5000.00', '0.00', '240.00', '4760.00'],
    ]);
    expect(result.accountTotals).toEqual({ openingBalance: '6500.00', totalIn: '500.00', totalOut: '340.00', closingBalance: '6660.00' });
    expect(result.categories).toEqual([
      { id: 'c-1', code: 'OPS', name: 'Operasional', count: 1, total: '100.00' },
      { id: null, code: null, name: 'Tanpa Kategori', count: 1, total: '40.00' },
    ]);
  });

  it('satu rekening: transfer masuk/keluar ikut dihitung', async () => {
    const kas = await fakePrisma(DATA).report('t-1', filters({ accountId: 'a-1' }));
    expect(kas.summary).toEqual({ totalIn: '500.00', totalOut: '100.00', net: '400.00' });
    expect(kas.accounts).toHaveLength(1);
    const bank = await fakePrisma(DATA).report('t-1', filters({ accountId: 'a-2' }));
    expect(bank.summary).toEqual({ totalIn: '0.00', totalOut: '240.00', net: '-240.00' });
  });

  it('filter kategori dan jenis', async () => {
    const byCategory = await fakePrisma(DATA).report('t-1', filters({ categoryId: 'c-1' }));
    expect(byCategory.summary).toEqual({ totalIn: '0.00', totalOut: '100.00', net: '-100.00' });
    expect(byCategory.categories).toHaveLength(1);
    const income = await fakePrisma(DATA).report('t-1', filters({ type: 'INCOME' }));
    expect(income.summary).toEqual({ totalIn: '300.00', totalOut: '0.00', net: '300.00' });
  });

  it('rekening/kategori company lain → not found', async () => {
    await expect(fakePrisma(DATA).report('t-1', filters({ accountId: 'zzz' }))).rejects.toThrow('Rekening not found');
    await expect(fakePrisma(DATA).report('t-1', filters({ categoryId: 'zzz' }))).rejects.toThrow('Kategori not found');
  });
});

describe('validasi query laporan kas & bank', () => {
  it('periode wajib dan maksimal 1 tahun', () => {
    expect(validateFinanceCashBankReportQuery({ from: '2026-12-01', to: '2026-12-31', type: 'EXPENSE', categoryId: 'c-1' })).toMatchObject({ type: 'EXPENSE', categoryId: 'c-1' });
    expect(() => validateFinanceCashBankReportQuery({ to: '2026-12-31' })).toThrow('from is required');
    expect(() => validateFinanceCashBankReportQuery({ from: '2025-01-01', to: '2026-12-31' })).toThrow('maksimal 1 tahun');
  });

  it('endpoint transaksi menerima filter categoryId', () => {
    expect(validateFinanceTransactionQuery({ categoryId: 'c-1' }).categoryId).toBe('c-1');
    expect(() => validateFinanceTransactionQuery({ categoryId: 'x'.repeat(37) })).toThrow('Invalid categoryId');
  });
});
