import { Prisma, type FinanceTransactionStatus, type FinanceTransactionType, type PrismaClient } from '@prisma/client';

export type FinanceLedgerFilters = {
  accountId: string;
  from: Date;
  to: Date;
  page: number;
  limit: number;
  /** true = semua baris terfilter tanpa pagination (untuk export). */
  all: boolean;
  type?: FinanceTransactionType | undefined;
  status?: FinanceTransactionStatus | undefined;
  search?: string | undefined;
};

const ZERO = new Prisma.Decimal(0);
const money = (value: Prisma.Decimal) => value.toDecimalPlaces(2).toFixed(2);

const SELECT = {
  id: true,
  number: true,
  type: true,
  status: true,
  source: true,
  sourceId: true,
  transactionDate: true,
  amount: true,
  description: true,
  accountId: true,
  account: { select: { id: true, name: true } },
  targetAccount: { select: { id: true, name: true } },
  category: { select: { id: true, name: true } },
  project: { select: { id: true, name: true } },
} satisfies Prisma.FinanceTransactionSelect;

type Row = Prisma.FinanceTransactionGetPayload<{ select: typeof SELECT }>;

/**
 * Buku besar satu rekening: saldo awal periode, mutasi debit/kredit, dan saldo berjalan.
 * Hanya transaksi CONFIRMED yang mengubah saldo (sama dengan financeBalances.ts).
 * Filter jenis/status/cari hanya menyaring baris tabel, tidak mengubah ringkasan saldo.
 */
export class FinanceLedgerUseCase {
  constructor(private prisma: PrismaClient) {}

  async ledger(tenantId: string, filters: FinanceLedgerFilters) {
    const account = await this.prisma.financeAccount.findFirst({
      where: { id: filters.accountId, tenantId },
      select: { id: true, code: true, name: true, accountNumber: true, type: true, isActive: true, openingBalance: true },
    });
    if (!account) throw new Error('Rekening not found');

    const touchesAccount = { OR: [{ accountId: account.id }, { targetAccountId: account.id, type: 'TRANSFER' as const }] };
    const [openingBalance, rows] = await Promise.all([
      this.balanceBefore(tenantId, account.id, account.openingBalance, filters.from),
      this.prisma.financeTransaction.findMany({
        where: { tenantId, transactionDate: { gte: filters.from, lte: filters.to }, ...touchesAccount },
        select: SELECT,
        orderBy: [{ transactionDate: 'asc' }, { createdAt: 'asc' }, { number: 'asc' }],
      }),
    ]);

    let balance = openingBalance;
    let totalDebit = ZERO;
    let totalCredit = ZERO;
    const lines = rows.map((row) => {
      const incoming = row.type === 'INCOME' || (row.type === 'TRANSFER' && row.accountId !== account.id);
      const debit = incoming ? row.amount : ZERO;
      const credit = incoming ? ZERO : row.amount;
      const confirmed = row.status === 'CONFIRMED';
      if (confirmed) {
        balance = balance.plus(debit).minus(credit);
        totalDebit = totalDebit.plus(debit);
        totalCredit = totalCredit.plus(credit);
      }
      return { row, debit, credit, balance: confirmed ? balance : null };
    });

    const search = filters.search?.trim().toLowerCase();
    const filtered = lines.filter(({ row }) => {
      if (filters.type && row.type !== filters.type) return false;
      if (filters.status && row.status !== filters.status) return false;
      if (!search) return true;
      return [row.number, row.description, row.project?.name].some((text) => text?.toLowerCase().includes(search));
    });
    const total = filtered.length;
    const limit = filters.all ? Math.max(total, 1) : filters.limit;
    const page = filters.all ? 1 : filters.page;
    const pageLines = filtered.slice((page - 1) * limit, page * limit);

    return {
      account: {
        id: account.id,
        code: account.code,
        name: account.name,
        accountNumber: account.accountNumber,
        type: account.type,
        isActive: account.isActive,
      },
      summary: {
        openingBalance: money(openingBalance),
        totalDebit: money(totalDebit),
        totalCredit: money(totalCredit),
        closingBalance: money(openingBalance.plus(totalDebit).minus(totalCredit)),
      },
      data: pageLines.map(({ row, debit, credit, balance: lineBalance }) => this.present(account.id, row, debit, credit, lineBalance)),
      meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  /** Saldo awal rekening + mutasi CONFIRMED sebelum tanggal `from`. */
  private async balanceBefore(tenantId: string, accountId: string, opening: Prisma.Decimal, from: Date) {
    const before = { tenantId, status: 'CONFIRMED' as const, transactionDate: { lt: from } };
    const [own, incoming] = await Promise.all([
      this.prisma.financeTransaction.groupBy({ by: ['type'], where: { ...before, accountId }, _sum: { amount: true } }),
      this.prisma.financeTransaction.aggregate({ where: { ...before, type: 'TRANSFER', targetAccountId: accountId }, _sum: { amount: true } }),
    ]);
    let balance = opening.plus(incoming._sum.amount ?? ZERO);
    for (const row of own) {
      const amount = row._sum.amount ?? ZERO;
      balance = row.type === 'INCOME' ? balance.plus(amount) : balance.minus(amount);
    }
    return balance;
  }

  private present(accountId: string, row: Row, debit: Prisma.Decimal, credit: Prisma.Decimal, balance: Prisma.Decimal | null) {
    const outgoingTransfer = row.type === 'TRANSFER' && row.accountId === accountId;
    return {
      id: row.id,
      number: row.number,
      transactionDate: row.transactionDate,
      description: row.description,
      type: row.type,
      status: row.status,
      debit: money(debit),
      credit: money(credit),
      balance: balance ? money(balance) : null,
      reference: row.source === 'MANUAL' || !row.sourceId ? null : { source: row.source, id: row.sourceId },
      project: row.project,
      category: row.category,
      counterAccount: row.type !== 'TRANSFER' ? null : outgoingTransfer ? row.targetAccount : row.account,
    };
  }
}
