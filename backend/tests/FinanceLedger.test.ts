import { jest } from '@jest/globals';
import { Prisma } from '@prisma/client';
import { FinanceLedgerUseCase, type FinanceLedgerFilters } from '../src/usecases/finance/FinanceLedgerUseCase.js';
import { validateFinanceLedgerQuery } from '../src/presentation/validation/financeLedger.js';

type Mock = jest.Mock<(...args: any[]) => any>;
const fn = (value?: unknown): Mock => jest.fn<(...args: any[]) => any>().mockResolvedValue(value);
const D = (value: string) => new Prisma.Decimal(value);

const filters = (over: Partial<FinanceLedgerFilters> = {}): FinanceLedgerFilters => ({
  accountId: 'a-1',
  from: new Date('2026-12-01T00:00:00Z'),
  to: new Date('2026-12-31T00:00:00Z'),
  page: 1,
  limit: 20,
  all: false,
  ...over,
});

const trx = (over: Record<string, unknown> = {}) => ({
  id: 'x',
  number: 'TRX-1',
  type: 'INCOME',
  status: 'CONFIRMED',
  source: 'MANUAL',
  sourceId: null,
  transactionDate: new Date('2026-12-05T00:00:00Z'),
  amount: D('100'),
  description: 'Setoran',
  accountId: 'a-1',
  account: { id: 'a-1', name: 'Kas' },
  targetAccount: null,
  category: null,
  project: null,
  ...over,
});

function setup(rows: unknown[], opts: { account?: unknown; before?: unknown[]; incomingBefore?: string | null } = {}) {
  const prisma: any = {
    financeAccount: {
      findFirst: fn(opts.account === undefined ? { id: 'a-1', code: 'K1', name: 'Kas', accountNumber: '123', type: 'CASH', isActive: true, openingBalance: D('1000') } : opts.account),
    },
    financeTransaction: {
      groupBy: fn(opts.before ?? []),
      aggregate: fn({ _sum: { amount: opts.incomingBefore ? D(opts.incomingBefore) : null } }),
      findMany: fn(rows),
    },
  };
  return { prisma, useCase: new FinanceLedgerUseCase(prisma) };
}

describe('FinanceLedgerUseCase', () => {
  it('menghitung saldo awal dari saldo pembukaan + mutasi CONFIRMED sebelum periode', async () => {
    const { prisma, useCase } = setup([], {
      before: [{ type: 'INCOME', _sum: { amount: D('500') } }, { type: 'EXPENSE', _sum: { amount: D('200') } }, { type: 'TRANSFER', _sum: { amount: D('50') } }],
      incomingBefore: '30',
    });
    const result = await useCase.ledger('t-1', filters());
    expect(result.summary).toEqual({ openingBalance: '1280.00', totalDebit: '0.00', totalCredit: '0.00', closingBalance: '1280.00' });
    expect(prisma.financeTransaction.groupBy.mock.calls[0][0].where).toMatchObject({ tenantId: 't-1', status: 'CONFIRMED', accountId: 'a-1', transactionDate: { lt: filters().from } });
    expect(prisma.financeAccount.findFirst.mock.calls[0][0].where).toEqual({ id: 'a-1', tenantId: 't-1' });
  });

  it('debit/kredit per jenis, saldo berjalan hanya dari CONFIRMED', async () => {
    const { useCase } = setup([
      trx({ id: '1', type: 'INCOME', amount: D('100') }),
      trx({ id: '2', type: 'EXPENSE', amount: D('40') }),
      trx({ id: '3', type: 'EXPENSE', amount: D('999'), status: 'PENDING' }),
      trx({ id: '4', type: 'TRANSFER', amount: D('10'), targetAccount: { id: 'a-2', name: 'Bank' } }),
      trx({ id: '5', type: 'TRANSFER', amount: D('25'), accountId: 'a-2', account: { id: 'a-2', name: 'Bank' }, targetAccount: { id: 'a-1', name: 'Kas' } }),
      trx({ id: '6', type: 'INCOME', amount: D('70'), status: 'REJECTED' }),
    ]);
    const result = await useCase.ledger('t-1', filters());
    expect(result.data.map((row) => [row.id, row.debit, row.credit, row.balance])).toEqual([
      ['1', '100.00', '0.00', '1100.00'],
      ['2', '0.00', '40.00', '1060.00'],
      ['3', '0.00', '999.00', null],
      ['4', '0.00', '10.00', '1050.00'],
      ['5', '25.00', '0.00', '1075.00'],
      ['6', '70.00', '0.00', null],
    ]);
    expect(result.data[3]!.counterAccount).toEqual({ id: 'a-2', name: 'Bank' });
    expect(result.data[4]!.counterAccount).toEqual({ id: 'a-2', name: 'Bank' });
    expect(result.summary).toEqual({ openingBalance: '1000.00', totalDebit: '125.00', totalCredit: '50.00', closingBalance: '1075.00' });
  });

  it('filter dan pagination tidak mengubah ringkasan maupun saldo berjalan', async () => {
    const rows = [
      trx({ id: '1', number: 'TRX-A', amount: D('100') }),
      trx({ id: '2', number: 'TRX-B', type: 'EXPENSE', amount: D('30') }),
      trx({ id: '3', number: 'TRX-C', type: 'EXPENSE', amount: D('20') }),
    ];
    const { useCase } = setup(rows);
    const filtered = await useCase.ledger('t-1', filters({ type: 'EXPENSE', limit: 1, page: 2 }));
    expect(filtered.data.map((row) => [row.id, row.balance])).toEqual([['3', '1050.00']]);
    expect(filtered.meta).toEqual({ total: 2, page: 2, limit: 1, totalPages: 2 });
    expect(filtered.summary.closingBalance).toBe('1050.00');

    const searched = await useCase.ledger('t-1', filters({ search: 'trx-b' }));
    expect(searched.data.map((row) => row.id)).toEqual(['2']);

    const all = await useCase.ledger('t-1', filters({ all: true, limit: 1 }));
    expect(all.data).toHaveLength(3);
  });

  it('rekening company lain → not found', async () => {
    const { useCase } = setup([], { account: null });
    await expect(useCase.ledger('t-1', filters())).rejects.toThrow('Rekening not found');
  });
});

describe('validateFinanceLedgerQuery', () => {
  const base = { accountId: 'a-1', from: '2026-12-01', to: '2026-12-31' };

  it('memvalidasi parameter wajib dan periode', () => {
    expect(validateFinanceLedgerQuery({ ...base, all: 'true', type: 'TRANSFER' })).toMatchObject({ accountId: 'a-1', page: 1, limit: 20, all: true, type: 'TRANSFER' });
    expect(() => validateFinanceLedgerQuery({ ...base, accountId: '' })).toThrow('accountId is required');
    expect(() => validateFinanceLedgerQuery({ ...base, to: undefined })).toThrow('to is required');
    expect(() => validateFinanceLedgerQuery({ ...base, from: '2027-01-01' })).toThrow('Invalid period');
    expect(() => validateFinanceLedgerQuery({ ...base, from: '2025-01-01' })).toThrow('maksimal 1 tahun');
    expect(() => validateFinanceLedgerQuery({ ...base, status: 'X' })).toThrow('status must be one of');
  });
});
