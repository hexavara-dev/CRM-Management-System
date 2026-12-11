import { Prisma, type FinanceAccountType, type PrismaClient } from '@prisma/client';
import { accountMovements } from './financeBalances.js';

export type FinanceAccountInput = {
  code?: string;
  name?: string;
  type?: FinanceAccountType;
  accountNumber?: string | null;
  ownerName?: string;
  openingBalance?: number;
  projectId?: string | null;
  isActive?: boolean;
};

export type FinanceAccountFilters = {
  page: number;
  limit: number;
  search?: string | undefined;
  isActive?: boolean | undefined;
  type?: FinanceAccountType | undefined;
  projectId?: string | undefined;
};

const SELECT = {
  id: true,
  code: true,
  name: true,
  type: true,
  accountNumber: true,
  ownerName: true,
  openingBalance: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  project: { select: { id: true, name: true } },
} satisfies Prisma.FinanceAccountSelect;

type Row = Prisma.FinanceAccountGetPayload<{ select: typeof SELECT }>;

/** Saldo saat ini = saldo awal + mutasi transaksi yang sudah dikonfirmasi. hasTransactions mengunci saldo awal, proyek, dan hapus. */
const present = (row: Row, movement: Prisma.Decimal | undefined, transactionCount: number) => ({
  ...row,
  openingBalance: row.openingBalance.toFixed(2),
  currentBalance: row.openingBalance.plus(movement ?? 0).toFixed(2),
  hasTransactions: transactionCount > 0,
});

/**
 * Master rekening kas & bank per company (modul Finance). Semua query dibatasi tenantId;
 * proyek yang dikaitkan harus milik company yang sama.
 */
export class FinanceAccountUseCase {
  constructor(private prisma: PrismaClient) {}

  async list(tenantId: string, filters: FinanceAccountFilters) {
    const search = filters.search?.trim();
    const where: Prisma.FinanceAccountWhereInput = {
      tenantId,
      ...(filters.isActive !== undefined ? { isActive: filters.isActive } : {}),
      ...(filters.type ? { type: filters.type } : {}),
      ...(filters.projectId ? { projectId: filters.projectId } : {}),
      ...(search
        ? { OR: [{ code: { contains: search } }, { name: { contains: search } }, { accountNumber: { contains: search } }, { ownerName: { contains: search } }] }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.financeAccount.findMany({
        where,
        select: SELECT,
        orderBy: [{ code: 'asc' }, { id: 'asc' }],
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit,
      }),
      this.prisma.financeAccount.count({ where }),
    ]);
    const ids = rows.map((row) => row.id);
    const [movements, counts] = await Promise.all([accountMovements(this.prisma, tenantId, ids), this.transactionCounts(ids)]);
    return {
      data: rows.map((row) => present(row, movements.get(row.id), counts.get(row.id) ?? 0)),
      meta: { total, page: filters.page, limit: filters.limit, totalPages: Math.max(1, Math.ceil(total / filters.limit)) },
    };
  }

  async create(tenantId: string, input: FinanceAccountInput) {
    const data = this.normalize(input, null);
    await this.assertUniqueCode(tenantId, data.code!);
    await this.assertProject(tenantId, data.projectId);
    const row = await this.prisma.financeAccount.create({
      data: {
        tenantId,
        code: data.code!,
        name: data.name!,
        type: data.type!,
        accountNumber: data.accountNumber ?? null,
        ownerName: data.ownerName!,
        openingBalance: new Prisma.Decimal(data.openingBalance ?? 0),
        projectId: data.projectId ?? null,
        isActive: data.isActive ?? true,
      },
      select: SELECT,
    });
    return present(row, undefined, 0);
  }

  async update(tenantId: string, id: string, input: FinanceAccountInput) {
    const existing = await this.findOwned(tenantId, id);
    const data = this.normalize(input, existing);
    if (data.code !== undefined) await this.assertUniqueCode(tenantId, data.code, id);
    if (data.projectId !== undefined) await this.assertProject(tenantId, data.projectId);
    const used = (await this.transactionCounts([id])).get(id) ?? 0;
    if (used > 0 && data.openingBalance !== undefined && !existing.openingBalance.equals(data.openingBalance)) {
      throw new Error(`Conflict: Saldo awal tidak bisa diubah karena rekening sudah dipakai ${used} transaksi`);
    }
    if (used > 0 && data.projectId !== undefined && (data.projectId ?? null) !== existing.projectId) {
      throw new Error(`Conflict: Proyek tidak bisa diubah karena rekening sudah dipakai ${used} transaksi`);
    }
    const row = await this.prisma.financeAccount.update({
      where: { id },
      data: {
        ...data,
        ...(data.openingBalance !== undefined ? { openingBalance: new Prisma.Decimal(data.openingBalance) } : {}),
      },
      select: SELECT,
    });
    const movements = await accountMovements(this.prisma, tenantId, [id]);
    return present(row, movements.get(id), used);
  }

  /** Rekening yang sudah dipakai transaksi tidak bisa dihapus; cukup dinonaktifkan. */
  async remove(tenantId: string, id: string) {
    await this.findOwned(tenantId, id);
    const used = (await this.transactionCounts([id])).get(id) ?? 0;
    if (used > 0) throw new Error(`Conflict: Rekening sudah dipakai ${used} transaksi, nonaktifkan saja`);
    await this.prisma.financeAccount.delete({ where: { id } });
    return { message: 'Rekening deleted' };
  }

  private async findOwned(tenantId: string, id: string) {
    const row = await this.prisma.financeAccount.findFirst({ where: { id, tenantId }, select: { id: true, type: true, accountNumber: true, openingBalance: true, projectId: true } });
    if (!row) throw new Error('Rekening not found');
    return row;
  }

  /** Jumlah transaksi (semua status) yang memakai rekening sebagai sumber atau tujuan. */
  private async transactionCounts(ids: string[]) {
    const counts = new Map<string, number>();
    if (!ids.length) return counts;
    const [own, incoming] = await Promise.all([
      this.prisma.financeTransaction.groupBy({ by: ['accountId'], where: { accountId: { in: ids } }, _count: { _all: true } }),
      this.prisma.financeTransaction.groupBy({ by: ['targetAccountId'], where: { targetAccountId: { in: ids } }, _count: { _all: true } }),
    ]);
    for (const row of own) counts.set(row.accountId, (counts.get(row.accountId) ?? 0) + row._count._all);
    for (const row of incoming) if (row.targetAccountId) counts.set(row.targetAccountId, (counts.get(row.targetAccountId) ?? 0) + row._count._all);
    return counts;
  }

  /** Rekening BANK wajib punya nomor rekening; rekening KAS tidak menyimpan nomor rekening. */
  private normalize(input: FinanceAccountInput, existing: { type: FinanceAccountType; accountNumber: string | null } | null) {
    const data = { ...input };
    const type = data.type ?? existing?.type;
    if (type === 'KAS') {
      if (data.type !== undefined || data.accountNumber !== undefined) data.accountNumber = null;
    } else {
      const accountNumber = data.accountNumber !== undefined ? data.accountNumber : existing?.accountNumber;
      if (!accountNumber) throw new Error('Invalid accountNumber: nomor rekening wajib diisi untuk rekening bank');
    }
    return data;
  }

  /** Unik per company; kolasi database tidak membedakan huruf besar/kecil. */
  private async assertUniqueCode(tenantId: string, code: string, exceptId?: string) {
    const existing = await this.prisma.financeAccount.findFirst({
      where: { tenantId, code, ...(exceptId ? { id: { not: exceptId } } : {}) },
      select: { id: true },
    });
    if (existing) throw new Error(`Conflict: Kode rekening "${code}" sudah dipakai`);
  }

  private async assertProject(tenantId: string, projectId: string | null | undefined) {
    if (!projectId) return;
    const project = await this.prisma.costProject.findFirst({ where: { id: projectId, tenantId }, select: { id: true } });
    if (!project) throw new Error('Proyek not found');
  }
}
