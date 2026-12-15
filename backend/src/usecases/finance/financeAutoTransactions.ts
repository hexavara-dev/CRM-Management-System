import { Prisma, type PrismaClient } from '@prisma/client';
import { accountBalance } from './financeBalances.js';

type Tx = Prisma.TransactionClient;
type Db = Tx | PrismaClient;

/** Nomor transaksi berikutnya: TRX-YYYYMM-0001 per company dan bulan transaksi. */
export async function nextTransactionNumber(db: Db, tenantId: string, date: Date) {
  const prefix = `TRX-${date.toISOString().slice(0, 7).replace('-', '')}-`;
  const last = await db.financeTransaction.findFirst({
    where: { tenantId, number: { startsWith: prefix } },
    orderBy: { number: 'desc' },
    select: { number: true },
  });
  const next = (last ? Number(last.number.slice(prefix.length)) || 0 : 0) + 1;
  return `${prefix}${String(next).padStart(4, '0')}`;
}

/** Ulangi seluruh operasi bila nomor transaksi bentrok dengan transaksi lain yang dibuat bersamaan. */
export async function retryOnNumberConflict<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') || attempt === 2) throw error;
    }
  }
}

/** Rekening harus milik company dan masih aktif. */
export async function assertActiveAccount(db: Db, tenantId: string, accountId: string) {
  const account = await db.financeAccount.findFirst({ where: { id: accountId, tenantId }, select: { isActive: true } });
  if (!account) throw new Error('Rekening not found');
  if (!account.isActive) throw new Error('Conflict: rekening sudah nonaktif');
}

/** Kategori pengeluaran harus milik company dan masih aktif. */
export async function assertActiveExpenseCategory(db: Db, tenantId: string, categoryId: string) {
  const category = await db.financeExpenseCategory.findFirst({ where: { id: categoryId, tenantId }, select: { isActive: true } });
  if (!category) throw new Error('Kategori pengeluaran not found');
  if (!category.isActive) throw new Error('Conflict: kategori pengeluaran sudah nonaktif');
}

/** Saldo rekening harus cukup untuk dikurangi `amount`. */
export async function assertFunds(db: Db, tenantId: string, accountId: string, amount: Prisma.Decimal) {
  const account = await db.financeAccount.findFirst({ where: { id: accountId, tenantId }, select: { id: true, openingBalance: true } });
  if (!account) throw new Error('Rekening not found');
  const balance = await accountBalance(db, tenantId, account);
  if (amount.greaterThan(balance)) throw new Error(`Conflict: saldo rekening tidak cukup (saldo Rp ${balance.toFixed(0)})`);
}

/** Setelah penerimaan dikurangi/dipindah/dihapus, saldo rekening lama tidak boleh menjadi minus. */
export async function assertNotNegative(db: Db, tenantId: string, accountId: string) {
  const account = await db.financeAccount.findFirst({ where: { id: accountId, tenantId }, select: { id: true, openingBalance: true } });
  if (!account) return;
  const balance = await accountBalance(db, tenantId, account);
  if (balance.isNegative()) throw new Error('Conflict: saldo rekening tidak cukup, dana penerimaan ini sudah terpakai');
}
