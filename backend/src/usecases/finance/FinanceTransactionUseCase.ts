import {
  Prisma,
  type FinanceTransactionSource,
  type FinanceTransactionStatus,
  type FinanceTransactionType,
  type PrismaClient,
} from '@prisma/client';
import { localStorage } from '../../infrastructure/storage/localStorage.js';
import { accountBalance, accountMovements } from './financeBalances.js';

type Tx = Prisma.TransactionClient;
type Db = Tx | PrismaClient;

export type FinanceTransactionActor = { tenantId: string; userId: string; canManage: boolean };
export type FinanceTransactionFile = { originalname: string; mimetype: string; size: number; buffer: Buffer };

export type FinanceTransactionInput = {
  type: FinanceTransactionType;
  accountId: string;
  targetAccountId: string | null;
  categoryId: string | null;
  projectId: string | null;
  transactionDate: Date;
  amount: number;
  description: string | null;
};

export type FinanceTransactionFilters = {
  page: number;
  limit: number;
  search?: string | undefined;
  type?: FinanceTransactionType | undefined;
  status?: FinanceTransactionStatus | undefined;
  source?: FinanceTransactionSource | undefined;
  accountId?: string | undefined;
  /** project = hanya transaksi proyek, company = hanya non-project. */
  scope?: 'project' | 'company' | undefined;
  from?: Date | undefined;
  to?: Date | undefined;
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
  rejectionReason: true,
  createdById: true,
  createdAt: true,
  confirmedAt: true,
  account: { select: { id: true, code: true, name: true } },
  targetAccount: { select: { id: true, code: true, name: true } },
  category: { select: { id: true, code: true, name: true } },
  project: { select: { id: true, name: true } },
  createdBy: { select: { name: true, email: true } },
  confirmedBy: { select: { name: true, email: true } },
} satisfies Prisma.FinanceTransactionSelect;

type Row = Prisma.FinanceTransactionGetPayload<{ select: typeof SELECT }>;

/**
 * Transaksi kas & bank per company. Transaksi manual dibuat PENDING dan baru memengaruhi saldo setelah dikonfirmasi.
 * Hanya pembuat yang boleh mengubah/menghapus transaksi manual yang belum dikonfirmasi.
 */
export class FinanceTransactionUseCase {
  constructor(private prisma: PrismaClient, private storage: typeof localStorage = localStorage) {}

  async list(actor: FinanceTransactionActor, filters: FinanceTransactionFilters) {
    const period = this.periodWhere(filters);
    const where = this.listWhere(actor.tenantId, filters, period);
    const [rows, total, summary, balance] = await Promise.all([
      this.prisma.financeTransaction.findMany({
        where,
        select: SELECT,
        orderBy: [{ transactionDate: 'desc' }, { createdAt: 'desc' }],
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit,
      }),
      this.prisma.financeTransaction.count({ where }),
      this.prisma.financeTransaction.groupBy({
        by: ['type'],
        where: { tenantId: actor.tenantId, status: 'CONFIRMED', ...period },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      this.totalBalance(actor.tenantId),
    ]);
    const totals = (type: FinanceTransactionType) => {
      const row = summary.find((item) => item.type === type);
      return { total: money(row?._sum.amount ?? ZERO), count: row?._count._all ?? 0 };
    };
    return {
      data: rows.map((row) => this.present(actor, row)),
      meta: { total, page: filters.page, limit: filters.limit, totalPages: Math.max(1, Math.ceil(total / filters.limit)) },
      summary: { income: totals('INCOME'), expense: totals('EXPENSE'), transfer: totals('TRANSFER'), balance: money(balance) },
    };
  }

  async detail(actor: FinanceTransactionActor, id: string) {
    const row = await this.prisma.financeTransaction.findFirst({
      where: { id, tenantId: actor.tenantId },
      select: { ...SELECT, attachments: { select: { id: true, fileName: true, fileUrl: true, fileType: true, fileSize: true }, orderBy: { sortOrder: 'asc' } } },
    });
    if (!row) throw new Error('Transaksi not found');
    return { ...this.present(actor, row), attachments: row.attachments };
  }

  async create(actor: FinanceTransactionActor, input: FinanceTransactionInput, files: FinanceTransactionFile[]) {
    this.assertManager(actor);
    if (!files.length) throw new Error('attachments is required');
    await this.assertRelations(this.prisma, actor.tenantId, input);
    await this.assertBalance(this.prisma, actor.tenantId, input);
    const uploaded = await this.upload(actor.tenantId, files);
    try {
      const id = await this.withNumber(actor.tenantId, input.transactionDate, (tx, number) =>
        tx.financeTransaction.create({
          data: {
            tenantId: actor.tenantId,
            number,
            type: input.type,
            transactionDate: input.transactionDate,
            amount: new Prisma.Decimal(input.amount),
            description: input.description,
            accountId: input.accountId,
            targetAccountId: input.targetAccountId,
            categoryId: input.categoryId,
            projectId: input.projectId,
            createdById: actor.userId,
            attachments: { create: uploaded.map((file, index) => ({ ...file, sortOrder: index })) },
          },
          select: { id: true },
        }),
      );
      return this.detail(actor, id);
    } catch (error) {
      await this.removeFiles(uploaded.map((file) => file.fileUrl));
      throw error;
    }
  }

  /** Ubah transaksi manual milik sendiri yang belum dikonfirmasi. Transaksi ditolak kembali menunggu konfirmasi. Lampiran baru menggantikan semua lampiran lama. */
  async update(actor: FinanceTransactionActor, id: string, input: FinanceTransactionInput, files: FinanceTransactionFile[]) {
    this.assertManager(actor);
    const existing = await this.findEditable(actor, id);
    if (existing.type !== input.type) throw new Error('Invalid type: jenis transaksi tidak bisa diubah');
    await this.assertRelations(this.prisma, actor.tenantId, input);
    await this.assertBalance(this.prisma, actor.tenantId, input);
    const uploaded = files.length ? await this.upload(actor.tenantId, files) : [];
    let oldUrls: string[] = [];
    try {
      await this.prisma.$transaction(async (tx) => {
        await this.findEditable(actor, id, tx);
        if (uploaded.length) {
          const old = await tx.financeTransactionAttachment.findMany({ where: { transactionId: id }, select: { fileUrl: true } });
          oldUrls = old.map((file) => file.fileUrl);
          await tx.financeTransactionAttachment.deleteMany({ where: { transactionId: id } });
          await tx.financeTransactionAttachment.createMany({ data: uploaded.map((file, index) => ({ ...file, transactionId: id, sortOrder: index })) });
        }
        await tx.financeTransaction.update({
          where: { id },
          data: {
            transactionDate: input.transactionDate,
            amount: new Prisma.Decimal(input.amount),
            description: input.description,
            accountId: input.accountId,
            targetAccountId: input.targetAccountId,
            categoryId: input.categoryId,
            projectId: input.projectId,
            status: 'PENDING',
            rejectionReason: null,
            confirmedById: null,
            confirmedAt: null,
          },
        });
      });
    } catch (error) {
      await this.removeFiles(uploaded.map((file) => file.fileUrl));
      throw error;
    }
    await this.removeFiles(oldUrls);
    return this.detail(actor, id);
  }

  async remove(actor: FinanceTransactionActor, id: string) {
    this.assertManager(actor);
    await this.findEditable(actor, id);
    const files = await this.prisma.financeTransactionAttachment.findMany({ where: { transactionId: id }, select: { fileUrl: true } });
    await this.prisma.financeTransaction.delete({ where: { id } });
    await this.removeFiles(files.map((file) => file.fileUrl));
    return { message: 'Transaksi deleted' };
  }

  /** Konfirmasi transaksi PENDING; saldo rekening sumber dicek lagi saat ini. */
  async confirm(actor: FinanceTransactionActor, id: string) {
    this.assertManager(actor);
    await this.prisma.$transaction(async (tx) => {
      const row = await tx.financeTransaction.findFirst({
        where: { id, tenantId: actor.tenantId },
        select: { status: true, type: true, accountId: true, amount: true },
      });
      if (!row) throw new Error('Transaksi not found');
      if (row.status !== 'PENDING') throw new Error('Conflict: hanya transaksi yang menunggu konfirmasi yang bisa dikonfirmasi');
      if (row.type !== 'INCOME') await this.assertFunds(tx, actor.tenantId, row.accountId, row.amount);
      await tx.financeTransaction.update({ where: { id }, data: { status: 'CONFIRMED', confirmedById: actor.userId, confirmedAt: new Date() } });
    });
    return this.detail(actor, id);
  }

  async reject(actor: FinanceTransactionActor, id: string, reason: string) {
    this.assertManager(actor);
    const row = await this.prisma.financeTransaction.findFirst({ where: { id, tenantId: actor.tenantId }, select: { status: true } });
    if (!row) throw new Error('Transaksi not found');
    if (row.status !== 'PENDING') throw new Error('Conflict: hanya transaksi yang menunggu konfirmasi yang bisa ditolak');
    await this.prisma.financeTransaction.update({
      where: { id },
      data: { status: 'REJECTED', rejectionReason: reason, confirmedById: actor.userId, confirmedAt: new Date() },
    });
    return this.detail(actor, id);
  }

  private present(actor: FinanceTransactionActor, row: Row) {
    const editable = actor.canManage && row.source === 'MANUAL' && row.status !== 'CONFIRMED' && row.createdById === actor.userId;
    return {
      id: row.id,
      number: row.number,
      type: row.type,
      status: row.status,
      source: row.source,
      transactionDate: row.transactionDate,
      amount: money(row.amount),
      description: row.description,
      rejectionReason: row.rejectionReason,
      account: row.account,
      targetAccount: row.targetAccount,
      category: row.category,
      project: row.project,
      reference: row.source === 'MANUAL' || !row.sourceId ? null : { source: row.source, id: row.sourceId },
      createdBy: row.createdBy,
      createdAt: row.createdAt,
      confirmedBy: row.confirmedBy,
      confirmedAt: row.confirmedAt,
      canEdit: editable,
      canDelete: editable,
      canConfirm: actor.canManage && row.status === 'PENDING',
    };
  }

  private periodWhere(filters: FinanceTransactionFilters): Prisma.FinanceTransactionWhereInput {
    if (!filters.from && !filters.to) return {};
    return { transactionDate: { ...(filters.from ? { gte: filters.from } : {}), ...(filters.to ? { lte: filters.to } : {}) } };
  }

  private listWhere(tenantId: string, filters: FinanceTransactionFilters, period: Prisma.FinanceTransactionWhereInput): Prisma.FinanceTransactionWhereInput {
    const search = filters.search?.trim();
    return {
      tenantId,
      ...period,
      ...(filters.type ? { type: filters.type } : {}),
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.source ? { source: filters.source } : {}),
      ...(filters.accountId ? { OR: [{ accountId: filters.accountId }, { targetAccountId: filters.accountId }] } : {}),
      ...(filters.scope === 'project' ? { projectId: { not: null } } : filters.scope === 'company' ? { projectId: null } : {}),
      ...(search
        ? {
            AND: [
              {
                OR: [
                  { number: { contains: search } },
                  { description: { contains: search } },
                  { account: { name: { contains: search } } },
                  { category: { name: { contains: search } } },
                  { project: { name: { contains: search } } },
                ],
              },
            ],
          }
        : {}),
    };
  }

  /** Total saldo seluruh rekening aktif (tidak dibatasi periode). */
  private async totalBalance(tenantId: string) {
    const accounts = await this.prisma.financeAccount.findMany({ where: { tenantId, isActive: true }, select: { id: true, openingBalance: true } });
    if (!accounts.length) return ZERO;
    const movements = await accountMovements(this.prisma, tenantId, accounts.map((account) => account.id));
    return accounts.reduce((sum, account) => sum.plus(account.openingBalance).plus(movements.get(account.id) ?? ZERO), ZERO);
  }

  private assertManager(actor: FinanceTransactionActor) {
    if (!actor.canManage) throw new Error('Forbidden: tidak memiliki akses mengelola transaksi');
  }

  private async findEditable(actor: FinanceTransactionActor, id: string, db: Db = this.prisma) {
    const row = await db.financeTransaction.findFirst({
      where: { id, tenantId: actor.tenantId },
      select: { id: true, type: true, status: true, source: true, createdById: true },
    });
    if (!row) throw new Error('Transaksi not found');
    if (row.source !== 'MANUAL') throw new Error('Conflict: transaksi otomatis hanya bisa diubah dari modul asalnya');
    if (row.status === 'CONFIRMED') throw new Error('Conflict: transaksi yang sudah dikonfirmasi tidak bisa diubah atau dihapus');
    if (row.createdById !== actor.userId) throw new Error('Forbidden: hanya pembuat transaksi yang bisa mengubah atau menghapusnya');
    return row;
  }

  /** Rekening, kategori, dan proyek harus milik company yang sama; rekening dan kategori harus aktif. */
  private async assertRelations(db: Db, tenantId: string, input: FinanceTransactionInput) {
    const account = await db.financeAccount.findFirst({ where: { id: input.accountId, tenantId }, select: { isActive: true } });
    if (!account) throw new Error('Rekening not found');
    if (!account.isActive) throw new Error('Conflict: rekening sudah nonaktif');
    if (input.type === 'TRANSFER') {
      if (!input.targetAccountId) throw new Error('targetAccountId is required');
      if (input.targetAccountId === input.accountId) throw new Error('Invalid targetAccountId: rekening tujuan harus berbeda dari rekening asal');
      const target = await db.financeAccount.findFirst({ where: { id: input.targetAccountId, tenantId }, select: { isActive: true } });
      if (!target) throw new Error('Rekening tujuan not found');
      if (!target.isActive) throw new Error('Conflict: rekening tujuan sudah nonaktif');
    } else if (input.targetAccountId) {
      throw new Error('Invalid targetAccountId: hanya untuk transfer');
    }
    if (input.type === 'EXPENSE') {
      if (!input.categoryId) throw new Error('categoryId is required');
      const category = await db.financeExpenseCategory.findFirst({ where: { id: input.categoryId, tenantId }, select: { isActive: true } });
      if (!category) throw new Error('Kategori pengeluaran not found');
      if (!category.isActive) throw new Error('Conflict: kategori pengeluaran sudah nonaktif');
    } else if (input.categoryId) {
      throw new Error('Invalid categoryId: kategori hanya untuk pengeluaran');
    }
    if (input.projectId) {
      const project = await db.costProject.findFirst({ where: { id: input.projectId, tenantId }, select: { id: true } });
      if (!project) throw new Error('Proyek not found');
    }
  }

  private async assertBalance(db: Db, tenantId: string, input: FinanceTransactionInput) {
    if (input.type !== 'INCOME') await this.assertFunds(db, tenantId, input.accountId, new Prisma.Decimal(input.amount));
  }

  private async assertFunds(db: Db, tenantId: string, accountId: string, amount: Prisma.Decimal) {
    const account = await db.financeAccount.findFirst({ where: { id: accountId, tenantId }, select: { id: true, openingBalance: true } });
    if (!account) throw new Error('Rekening not found');
    const balance = await accountBalance(db, tenantId, account);
    if (amount.greaterThan(balance)) throw new Error(`Conflict: saldo rekening tidak cukup (saldo Rp ${balance.toFixed(0)})`);
  }

  /** Nomor TRX-YYYYMM-0001 per company dan bulan transaksi; diulang bila bentrok dengan transaksi lain yang bersamaan. */
  private async withNumber(tenantId: string, date: Date, create: (tx: Tx, number: string) => Promise<{ id: string }>) {
    const prefix = `TRX-${date.toISOString().slice(0, 7).replace('-', '')}-`;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await this.prisma.$transaction(async (tx) => {
          const last = await tx.financeTransaction.findFirst({
            where: { tenantId, number: { startsWith: prefix } },
            orderBy: { number: 'desc' },
            select: { number: true },
          });
          const next = (last ? Number(last.number.slice(prefix.length)) || 0 : 0) + 1;
          return (await create(tx, `${prefix}${String(next).padStart(4, '0')}`)).id;
        });
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') || attempt === 2) throw error;
      }
    }
    throw new Error('Gagal membuat nomor transaksi');
  }

  private async upload(tenantId: string, files: FinanceTransactionFile[]) {
    const uploaded: { fileName: string; fileUrl: string; fileType: string; fileSize: number }[] = [];
    try {
      for (const file of files) {
        const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
        const filePath = `${tenantId}/finance/transactions/${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${safeName}`;
        await this.storage.upload(filePath, file.buffer);
        uploaded.push({ fileName: file.originalname.slice(0, 255), fileUrl: this.storage.getPublicUrl(filePath).publicUrl, fileType: file.mimetype, fileSize: file.size });
      }
    } catch (error) {
      await this.removeFiles(uploaded.map((file) => file.fileUrl));
      throw error;
    }
    return uploaded;
  }

  private async removeFiles(urls: string[]) {
    for (const url of urls) {
      try {
        await this.storage.remove([this.storage.getFilePathFromPublicUrl(url)]);
      } catch (error) {
        console.error('Failed to remove finance transaction file:', error);
      }
    }
  }
}
