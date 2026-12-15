import { Prisma, type PrismaClient } from '@prisma/client';

type Db = Prisma.TransactionClient | PrismaClient;
const ZERO = new Prisma.Decimal(0);

/**
 * Mutasi bersih per rekening dari transaksi CONFIRMED:
 * penerimaan + transfer masuk − pengeluaran − transfer keluar. Rekening tanpa transaksi tidak ada di map (berarti 0).
 */
export async function accountMovements(db: Db, tenantId: string, accountIds?: string[]) {
  const scope = accountIds ? { in: accountIds } : undefined;
  const [own, incoming] = await Promise.all([
    db.financeTransaction.groupBy({
      by: ['accountId', 'type'],
      where: { tenantId, status: 'CONFIRMED', ...(scope ? { accountId: scope } : {}) },
      _sum: { amount: true },
    }),
    db.financeTransaction.groupBy({
      by: ['targetAccountId'],
      where: { tenantId, status: 'CONFIRMED', type: 'TRANSFER', ...(scope ? { targetAccountId: scope } : {}) },
      _sum: { amount: true },
    }),
  ]);
  const movements = new Map<string, Prisma.Decimal>();
  const add = (id: string | null, value: Prisma.Decimal) => {
    if (id) movements.set(id, (movements.get(id) ?? ZERO).plus(value));
  };
  for (const row of own) {
    const amount = row._sum.amount ?? ZERO;
    add(row.accountId, row.type === 'INCOME' ? amount : amount.negated());
  }
  for (const row of incoming) add(row.targetAccountId, row._sum.amount ?? ZERO);
  return movements;
}

/** Saldo satu rekening saat ini (saldo awal + mutasi CONFIRMED). */
export async function accountBalance(db: Db, tenantId: string, account: { id: string; openingBalance: Prisma.Decimal }) {
  const movements = await accountMovements(db, tenantId, [account.id]);
  return account.openingBalance.plus(movements.get(account.id) ?? ZERO);
}
