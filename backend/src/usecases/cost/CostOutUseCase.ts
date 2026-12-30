import { Prisma, type CostOutStatus, type PrismaClient } from '@prisma/client';
import { localStorage } from '../../infrastructure/storage/localStorage.js';
import {
  assertActiveAccount,
  assertActiveExpenseCategory,
  assertFunds,
  nextTransactionNumber,
  retryOnNumberConflict,
} from '../finance/financeAutoTransactions.js';
import { CostWbsUseCase } from './CostWbsUseCase.js';

/**
 * seeAll = cost.projects.manage (semua proyek company); canCreate = cost.out.create; canApprove = cost.out.approve.
 * Selain itu user hanya melihat proyek tempat ia menjadi anggota.
 */
export type CostOutActor = { tenantId: string; userId: string; seeAll: boolean; canCreate: boolean; canApprove: boolean };
export type CostOutItemInput = { categoryId: string; description: string; unitCost: number; quantity: number };
export type CostOutCreateInput = {
  /** Opsional: null = pengeluaran umum proyek tanpa pekerjaan WBS. */
  wbsItemId: string | null;
  /** Opsional: null = tanpa vendor/supplier. */
  vendorId: string | null;
  activityName: string;
  transactionDate: Date;
  items: CostOutItemInput[];
};
export type CostOutFile = { originalname: string; mimetype: string; buffer: Buffer };
/** Pembayaran saat disetujui: dicatat otomatis sebagai pengeluaran Finance yang sudah dikonfirmasi. */
export type CostOutPaymentInput = { accountId: string; categoryId: string; paymentDate: Date };

type Tx = Prisma.TransactionClient;
type Db = Tx | PrismaClient;

const D = (value: Prisma.Decimal | string | number) => new Prisma.Decimal(value);
const money = (value: Prisma.Decimal) => value.toDecimalPlaces(2).toFixed(2);
const OPEN: CostOutStatus[] = ['PENDING', 'IN_REVIEW'];
/** Status yang masih boleh diubah atau dihapus pengaju. Disetujui terkunci karena sudah masuk biaya aktual. */
const EDITABLE: CostOutStatus[] = ['PENDING', 'REJECTED'];
const userSelect = { select: { id: true, name: true } } as const;

const listSelect = {
  id: true,
  activityName: true,
  transactionDate: true,
  totalAmount: true,
  status: true,
  createdAt: true,
  wbsItemId: true,
  wbsItem: { select: { description: true } },
  vendor: { select: { id: true, name: true } },
  submittedBy: userSelect,
  _count: { select: { items: true } },
  /** Item pertama untuk ringkasan kartu pengajuan. */
  items: {
    take: 1,
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    select: { description: true, unitCost: true, quantity: true, category: { select: { name: true } } },
  },
} satisfies Prisma.CostOutSelect;

/** Total item: harga satuan × jumlah, dibulatkan 2 desimal. */
export const itemTotal = (item: Pick<CostOutItemInput, 'unitCost' | 'quantity'>) => D(item.unitCost).mul(D(item.quantity)).toDecimalPlaces(2);

/**
 * Pengeluaran proyek dengan nota dan alur persetujuan (Menunggu → Diproses → Disetujui/Ditolak).
 * Hanya pengeluaran Disetujui yang dihitung sebagai biaya aktual.
 */
export class CostOutUseCase {
  private wbs: CostWbsUseCase;

  constructor(private prisma: PrismaClient, private storage: typeof localStorage = localStorage) {
    this.wbs = new CostWbsUseCase(prisma);
  }

  async list(actor: CostOutActor, projectId: string, status?: CostOutStatus) {
    const project = await this.findProject(this.prisma, actor, projectId);
    const [rows, totals, tree] = await Promise.all([
      this.prisma.costOut.findMany({
        where: { projectId, ...(status ? { status } : {}) },
        orderBy: [{ transactionDate: 'desc' }, { createdAt: 'desc' }],
        select: listSelect,
      }),
      this.prisma.costOut.groupBy({ by: ['status'], where: { projectId }, _sum: { totalAmount: true }, _count: { _all: true } }),
      this.wbs.tree(this.wbsActor(actor), projectId),
    ]);
    const codes = new Map(tree.items.map((item) => [item.id, item.code]));
    return {
      project: { id: project.id, name: project.name },
      costOuts: rows.map((row) => this.listRow(row, codes)),
      summary: this.summary(project.budget, totals, tree.summary.totalRab, tree.summary.costLimit),
    };
  }

  async detail(actor: CostOutActor, projectId: string, costOutId: string) {
    await this.findProject(this.prisma, actor, projectId);
    const row = await this.prisma.costOut.findFirst({
      where: { id: costOutId, projectId },
      select: {
        ...listSelect,
        notaFileName: true,
        notaFileUrl: true,
        notaFileType: true,
        paymentProofFileName: true,
        paymentProofFileUrl: true,
        paymentProofFileType: true,
        reviewedBy: userSelect,
        reviewedAt: true,
        rejectionReason: true,
        updatedAt: true,
        items: {
          orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
          select: { id: true, description: true, unitCost: true, quantity: true, total: true, category: { select: { id: true, name: true, costType: true } } },
        },
      },
    });
    if (!row) throw new Error('Pengeluaran not found');
    const [codes, finance] = await Promise.all([
      this.wbsCodes(actor, projectId),
      this.prisma.financeTransaction.findFirst({
        where: { tenantId: actor.tenantId, source: 'COST_OUT', sourceId: costOutId },
        select: { id: true, number: true, account: { select: { id: true, code: true, name: true } }, category: { select: { id: true, name: true } } },
      }),
    ]);
    return {
      ...this.listRow(row, codes),
      nota: { fileName: row.notaFileName, fileUrl: row.notaFileUrl, fileType: row.notaFileType },
      paymentProof: row.paymentProofFileUrl
        ? { fileName: row.paymentProofFileName, fileUrl: row.paymentProofFileUrl, fileType: row.paymentProofFileType }
        : null,
      /** Pengeluaran Finance hasil persetujuan; null untuk pengajuan lama atau yang belum disetujui. */
      financeTransaction: finance,
      reviewedBy: row.reviewedBy,
      reviewedAt: row.reviewedAt,
      rejectionReason: row.rejectionReason,
      updatedAt: row.updatedAt,
      items: row.items.map((item) => ({
        id: item.id,
        category: item.category,
        description: item.description,
        unitCost: money(D(item.unitCost)),
        quantity: D(item.quantity).toFixed(3),
        total: money(D(item.total)),
      })),
      canDelete: EDITABLE.includes(row.status) && row.submittedBy?.id === actor.userId && actor.canCreate,
      canEdit: EDITABLE.includes(row.status) && row.submittedBy?.id === actor.userId && actor.canCreate,
      canReview: actor.canApprove && OPEN.includes(row.status),
    };
  }

  /** Pilihan form ajukan: pekerjaan WBS paling bawah, vendor aktif, kategori CBS proyek, dan saran deskripsi item. */
  async options(actor: CostOutActor, projectId: string) {
    this.assertCreator(actor);
    const tree = await this.wbs.tree(this.wbsActor(actor), projectId);
    const [vendors, descriptions] = await Promise.all([
      this.prisma.costVendor.findMany({ where: { tenantId: actor.tenantId, isActive: true }, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
      this.prisma.costItemDescription.findMany({
        where: { tenantId: actor.tenantId, isActive: true },
        orderBy: { description: 'asc' },
        select: { description: true },
      }),
    ]);
    return {
      wbsItems: tree.items.filter((item) => item.isLeaf).map((item) => ({ id: item.id, code: item.code, description: item.description, total: item.total })),
      vendors,
      categories: tree.categories.filter((category) => category.isActive).map(({ id, name, costType }) => ({ id, name, costType })),
      descriptions: descriptions.map((row) => row.description),
    };
  }

  async create(actor: CostOutActor, projectId: string, input: CostOutCreateInput, nota: CostOutFile) {
    this.assertCreator(actor);
    await this.findProject(this.prisma, actor, projectId);
    const filePath = this.filePath(actor.tenantId, projectId, 'nota', nota.originalname);
    await this.storage.upload(filePath, nota.buffer);
    const { publicUrl } = this.storage.getPublicUrl(filePath);

    let id: string;
    try {
      id = await this.prisma.$transaction(async (tx) => (await this.insert(tx, actor, projectId, input, nota, publicUrl)).id);
    } catch (error) {
      await this.removeFiles([publicUrl]);
      throw error;
    }
    return this.detail(actor, projectId, id);
  }

  /**
   * Catat pengeluaran tanpa pengajuan: dibuat langsung Disetujui beserta bukti pembayaran dan pengeluaran Finance,
   * semuanya dalam satu transaksi (gagal satu, batal semua).
   */
  async record(actor: CostOutActor, projectId: string, input: CostOutCreateInput, nota: CostOutFile, proof: CostOutFile, payment: CostOutPaymentInput) {
    this.assertCreator(actor);
    await this.findProject(this.prisma, actor, projectId);
    const notaPath = this.filePath(actor.tenantId, projectId, 'nota', nota.originalname);
    await this.storage.upload(notaPath, nota.buffer);
    const notaUrl = this.storage.getPublicUrl(notaPath).publicUrl;
    let proofUrl: string | null = null;
    let id: string;
    try {
      const proofPath = this.filePath(actor.tenantId, projectId, 'bukti', proof.originalname);
      await this.storage.upload(proofPath, proof.buffer);
      const uploadedProof = this.storage.getPublicUrl(proofPath).publicUrl;
      proofUrl = uploadedProof;
      id = await retryOnNumberConflict(() =>
        this.prisma.$transaction(async (tx) => {
          const created = await this.insert(tx, actor, projectId, input, nota, notaUrl);
          await this.settle(tx, actor, projectId, created, ['PENDING'], proof, uploadedProof, payment);
          return created.id;
        }),
      );
    } catch (error) {
      await this.removeFiles([notaUrl, proofUrl]);
      throw error;
    }
    return this.detail(actor, projectId, id);
  }

  /**
   * Pengaju mengubah pengajuannya selama Menunggu atau Ditolak. Item diganti seluruhnya; pengajuan Ditolak
   * otomatis diajukan ulang (kembali Menunggu). Nota hanya diganti bila dikirim.
   */
  async update(actor: CostOutActor, projectId: string, costOutId: string, input: CostOutCreateInput, nota?: CostOutFile) {
    this.assertCreator(actor);
    await this.findProject(this.prisma, actor, projectId);
    const row = await this.findCostOut(this.prisma, projectId, costOutId);
    this.assertEditable(actor, row, 'mengubah');
    let publicUrl: string | null = null;
    if (nota) {
      const filePath = this.filePath(actor.tenantId, projectId, 'nota', nota.originalname);
      await this.storage.upload(filePath, nota.buffer);
      publicUrl = this.storage.getPublicUrl(filePath).publicUrl;
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        await this.findProject(tx, actor, projectId);
        await this.assertRelations(tx, actor.tenantId, projectId, input);
        const items = input.items.map((item) => ({ ...item, total: itemTotal(item) }));
        const totalAmount = items.reduce((sum, item) => sum.add(item.total), D(0));
        if (totalAmount.lte(0)) throw new Error('Invalid items: total pengeluaran harus lebih dari 0');
        // Hanya berhasil bila status belum berubah sejak dibaca (mis. baru saja disetujui).
        const updated = await tx.costOut.updateMany({
          where: { id: costOutId, status: { in: EDITABLE } },
          data: {
            wbsItemId: input.wbsItemId,
            vendorId: input.vendorId,
            activityName: input.activityName,
            transactionDate: input.transactionDate,
            totalAmount,
            status: 'PENDING',
            reviewedById: null,
            reviewedAt: null,
            rejectionReason: null,
            ...(nota && publicUrl ? { notaFileName: nota.originalname, notaFileUrl: publicUrl, notaFileType: nota.mimetype } : {}),
          },
        });
        if (updated.count === 0) throw new Error('Conflict: status pengajuan sudah berubah, muat ulang halaman');
        await tx.costOutItem.deleteMany({ where: { costOutId } });
        await tx.costOutItem.createMany({
          data: items.map((item, index) => ({
            costOutId,
            sortOrder: index,
            categoryId: item.categoryId,
            description: item.description,
            unitCost: item.unitCost,
            quantity: item.quantity,
            total: item.total,
          })),
        });
      });
    } catch (error) {
      if (publicUrl) await this.removeFiles([publicUrl]);
      throw error;
    }
    if (publicUrl) await this.removeFiles([row.notaFileUrl]);
    return this.detail(actor, projectId, costOutId);
  }

  /** Pengaju menghapus pengajuannya sendiri selama Menunggu atau Ditolak; item dan nota ikut terhapus. */
  async remove(actor: CostOutActor, projectId: string, costOutId: string) {
    this.assertCreator(actor);
    await this.findProject(this.prisma, actor, projectId);
    const row = await this.findCostOut(this.prisma, projectId, costOutId);
    this.assertEditable(actor, row, 'menghapus');
    const deleted = await this.prisma.costOut.deleteMany({ where: { id: costOutId, status: { in: EDITABLE } } });
    if (deleted.count === 0) throw new Error('Conflict: status pengajuan sudah berubah');
    await this.removeFiles([row.notaFileUrl]);
    return { message: 'Pengeluaran deleted' };
  }

  /** Menandai pengajuan sedang diperiksa. */
  async process(actor: CostOutActor, projectId: string, costOutId: string) {
    this.assertApprover(actor);
    await this.findProject(this.prisma, actor, projectId);
    await this.findCostOut(this.prisma, projectId, costOutId);
    await this.transition(costOutId, ['PENDING'], { status: 'IN_REVIEW', reviewedById: actor.userId, reviewedAt: new Date() });
    return this.detail(actor, projectId, costOutId);
  }

  /** Menyetujui dengan bukti pembayaran; file dihapus lagi bila status sudah berubah. */
  async approve(actor: CostOutActor, projectId: string, costOutId: string, proof: CostOutFile, payment: CostOutPaymentInput) {
    this.assertApprover(actor);
    await this.findProject(this.prisma, actor, projectId);
    const row = await this.findCostOut(this.prisma, projectId, costOutId);
    if (!OPEN.includes(row.status)) throw new Error('Conflict: pengajuan sudah disetujui atau ditolak');
    await this.assertPayment(this.prisma, actor.tenantId, payment, D(row.totalAmount));
    const filePath = this.filePath(actor.tenantId, projectId, 'bukti', proof.originalname);
    await this.storage.upload(filePath, proof.buffer);
    const { publicUrl } = this.storage.getPublicUrl(filePath);
    try {
      await retryOnNumberConflict(() =>
        this.prisma.$transaction(async (tx) => {
          await this.settle(tx, actor, projectId, row, OPEN, proof, publicUrl, payment);
        }),
      );
    } catch (error) {
      await this.removeFiles([publicUrl]);
      throw error;
    }
    return this.detail(actor, projectId, costOutId);
  }

  async reject(actor: CostOutActor, projectId: string, costOutId: string, reason: string) {
    this.assertApprover(actor);
    await this.findProject(this.prisma, actor, projectId);
    await this.findCostOut(this.prisma, projectId, costOutId);
    await this.transition(costOutId, OPEN, { status: 'REJECTED', reviewedById: actor.userId, reviewedAt: new Date(), rejectionReason: reason });
    return this.detail(actor, projectId, costOutId);
  }

  /** Antrean Menunggu/Diproses dari semua proyek yang bisa dilihat penyetuju, paling lama di atas. */
  async approvals(actor: CostOutActor) {
    this.assertApprover(actor);
    const rows = await this.prisma.costOut.findMany({
      where: { status: { in: OPEN }, project: this.projectScope(actor) },
      orderBy: [{ createdAt: 'asc' }],
      take: 500,
      select: { ...listSelect, project: { select: { id: true, name: true } } },
    });
    return {
      costOuts: rows.map((row) => ({ ...this.listRow(row, new Map()), project: row.project })),
      summary: {
        count: rows.length,
        totalAmount: money(rows.reduce((sum, row) => sum.add(D(row.totalAmount)), D(0))),
      },
    };
  }

  private listRow(
    row: Prisma.CostOutGetPayload<{ select: typeof listSelect }>,
    codes: Map<string, string>
  ) {
    return {
      id: row.id,
      activityName: row.activityName,
      transactionDate: row.transactionDate.toISOString().slice(0, 10),
      totalAmount: money(D(row.totalAmount)),
      status: row.status,
      createdAt: row.createdAt,
      wbsItem: row.wbsItemId && row.wbsItem ? { id: row.wbsItemId, code: codes.get(row.wbsItemId) ?? null, description: row.wbsItem.description } : null,
      vendor: row.vendor,
      submittedBy: row.submittedBy,
      itemCount: row._count.items,
      firstItem: row.items[0]
        ? {
            description: row.items[0].description,
            category: row.items[0].category.name,
            unitCost: money(D(row.items[0].unitCost)),
            quantity: D(row.items[0].quantity).toFixed(3),
          }
        : null,
    };
  }

  private summary(
    budgetValue: Prisma.Decimal | string,
    totals: { status: CostOutStatus; _sum: { totalAmount: Prisma.Decimal | null }; _count: { _all: number } }[],
    totalRab: string,
    costLimit: string
  ) {
    const sum = (statuses: CostOutStatus[]) =>
      totals.filter((row) => statuses.includes(row.status)).reduce((total, row) => total.add(D(row._sum.totalAmount ?? 0)), D(0));
    const count = (statuses: CostOutStatus[]) => totals.filter((row) => statuses.includes(row.status)).reduce((total, row) => total + row._count._all, 0);
    const budget = D(budgetValue);
    const approved = sum(['APPROVED']);
    const pending = sum(OPEN);
    return {
      budget: money(budget),
      totalRab,
      /** Batas biaya aktual (RAP = total WBS; RAB = setelah margin). */
      costLimit,
      /** Sisa batas biaya bila semua yang menunggu ikut disetujui; hanya untuk peringatan, tidak memblokir. */
      availableCostLimit: money(D(costLimit).sub(approved).sub(pending)),
      approved: money(approved),
      pending: money(pending),
      pendingCount: count(OPEN),
      rejectedCount: count(['REJECTED']),
      /** Anggaran dikurangi pengeluaran disetujui; minus berarti melebihi anggaran. */
      remainingBudget: money(budget.sub(approved)),
      /** Sisa anggaran bila semua yang menunggu ikut disetujui; dipakai untuk peringatan di form. */
      availableBudget: money(budget.sub(approved).sub(pending)),
    };
  }

  private async wbsCodes(actor: CostOutActor, projectId: string) {
    const tree = await this.wbs.tree(this.wbsActor(actor), projectId);
    return new Map(tree.items.map((item) => [item.id, item.code]));
  }

  private wbsActor(actor: CostOutActor) {
    return { tenantId: actor.tenantId, userId: actor.userId, seeAll: actor.seeAll, canManage: false };
  }

  private async assertRelations(tx: Tx, tenantId: string, projectId: string, input: CostOutCreateInput) {
    const [wbsItem, vendor, selections] = await Promise.all([
      input.wbsItemId ? tx.costWbsItem.findFirst({ where: { id: input.wbsItemId, projectId }, select: { id: true, _count: { select: { children: true } } } }) : null,
      input.vendorId ? tx.costVendor.findFirst({ where: { id: input.vendorId, tenantId, isActive: true }, select: { id: true } }) : null,
      tx.costProjectCategory.findMany({ where: { projectId, category: { isActive: true } }, select: { categoryId: true } }),
    ]);
    if (input.wbsItemId && !wbsItem) throw new Error('Invalid wbsItemId: pilih pekerjaan WBS proyek ini');
    if (wbsItem && wbsItem._count.children > 0) throw new Error('Invalid wbsItemId: pilih pekerjaan paling bawah');
    if (input.vendorId && !vendor) throw new Error('Invalid vendorId: pilih vendor aktif company ini');
    const allowed = new Set(selections.map((row) => row.categoryId));
    if (input.items.some((item) => !allowed.has(item.categoryId))) throw new Error('Invalid items: kategori CBS harus kategori aktif yang dipilih di proyek');
  }

  /** Buat baris pengeluaran (status awal Menunggu) beserta itemnya; relasi diperiksa milik proyek/company. */
  private async insert(tx: Tx, actor: CostOutActor, projectId: string, input: CostOutCreateInput, nota: CostOutFile, notaUrl: string) {
    await this.findProject(tx, actor, projectId);
    await this.assertRelations(tx, actor.tenantId, projectId, input);
    const items = input.items.map((item) => ({ ...item, total: itemTotal(item) }));
    const totalAmount = items.reduce((sum, item) => sum.add(item.total), D(0));
    if (totalAmount.lte(0)) throw new Error('Invalid items: total pengeluaran harus lebih dari 0');
    return tx.costOut.create({
      data: {
        projectId,
        wbsItemId: input.wbsItemId,
        vendorId: input.vendorId,
        activityName: input.activityName,
        transactionDate: input.transactionDate,
        totalAmount,
        notaFileName: nota.originalname,
        notaFileUrl: notaUrl,
        notaFileType: nota.mimetype,
        submittedById: actor.userId,
        items: {
          create: items.map((item, index) => ({
            sortOrder: index,
            categoryId: item.categoryId,
            description: item.description,
            unitCost: item.unitCost,
            quantity: item.quantity,
            total: item.total,
          })),
        },
      },
      select: { id: true, totalAmount: true, activityName: true },
    });
  }

  /** Setujui (hanya bila status masih salah satu dari daftar from) lalu catat pengeluaran Finance terkonfirmasi. */
  private async settle(
    tx: Tx,
    actor: CostOutActor,
    projectId: string,
    row: { id: string; totalAmount: Prisma.Decimal; activityName: string },
    from: CostOutStatus[],
    proof: CostOutFile,
    proofUrl: string,
    payment: CostOutPaymentInput
  ) {
    const updated = await tx.costOut.updateMany({
      where: { id: row.id, status: { in: from } },
      data: {
        status: 'APPROVED',
        reviewedById: actor.userId,
        reviewedAt: new Date(),
        rejectionReason: null,
        paymentProofFileName: proof.originalname,
        paymentProofFileUrl: proofUrl,
        paymentProofFileType: proof.mimetype,
      },
    });
    if (updated.count === 0) throw new Error('Conflict: status pengajuan sudah berubah, muat ulang halaman');
    await this.assertPayment(tx, actor.tenantId, payment, D(row.totalAmount));
    await tx.financeTransaction.create({
      data: {
        tenantId: actor.tenantId,
        number: await nextTransactionNumber(tx, actor.tenantId, payment.paymentDate),
        type: 'EXPENSE',
        status: 'CONFIRMED',
        source: 'COST_OUT',
        sourceId: row.id,
        transactionDate: payment.paymentDate,
        amount: D(row.totalAmount),
        description: row.activityName.slice(0, 255),
        accountId: payment.accountId,
        categoryId: payment.categoryId,
        projectId,
        createdById: actor.userId,
        confirmedById: actor.userId,
        confirmedAt: new Date(),
        attachments: {
          create: [{ fileName: proof.originalname.slice(0, 255), fileUrl: proofUrl, fileType: proof.mimetype, fileSize: proof.buffer.length }],
        },
      },
    });
  }

  /** Rekening dan kategori Finance aktif milik company, dan saldo rekening cukup untuk total pengajuan. */
  private async assertPayment(db: Db, tenantId: string, payment: CostOutPaymentInput, amount: Prisma.Decimal) {
    await assertActiveAccount(db, tenantId, payment.accountId);
    await assertActiveExpenseCategory(db, tenantId, payment.categoryId);
    await assertFunds(db, tenantId, payment.accountId, amount);
  }

  /** Ubah status hanya bila status saat ini masih salah satu `from` (aman terhadap dua penyetuju sekaligus). */
  private async transition(costOutId: string, from: CostOutStatus[], data: Prisma.CostOutUncheckedUpdateManyInput) {
    const updated = await this.prisma.costOut.updateMany({ where: { id: costOutId, status: { in: from } }, data });
    if (updated.count === 0) throw new Error('Conflict: status pengajuan sudah berubah, muat ulang halaman');
  }

  private assertCreator(actor: CostOutActor) {
    if (!actor.canCreate) throw new Error('Unauthorized: tidak boleh mengajukan pengeluaran');
  }

  private assertEditable(actor: CostOutActor, row: { status: CostOutStatus; submittedById: string | null }, action: string) {
    if (row.submittedById !== actor.userId) throw new Error(`Unauthorized: hanya pengaju yang bisa ${action} pengajuan`);
    if (!EDITABLE.includes(row.status)) throw new Error(`Conflict: hanya pengajuan Menunggu atau Ditolak yang bisa ${action === 'mengubah' ? 'diubah' : 'dihapus'}`);
  }

  private assertApprover(actor: CostOutActor) {
    if (!actor.canApprove) throw new Error('Unauthorized: tidak boleh menyetujui pengeluaran');
  }

  private projectScope(actor: CostOutActor): Prisma.CostProjectWhereInput {
    return { tenantId: actor.tenantId, ...(actor.seeAll ? {} : { members: { some: { userId: actor.userId } } }) };
  }

  private async findProject(db: Db, actor: CostOutActor, projectId: string) {
    const project = await db.costProject.findFirst({ where: { id: projectId, ...this.projectScope(actor) }, select: { id: true, name: true, budget: true } });
    if (!project) throw new Error('Proyek not found');
    return project;
  }

  private async findCostOut(db: Db, projectId: string, costOutId: string) {
    const row = await db.costOut.findFirst({
      where: { id: costOutId, projectId },
      select: { id: true, status: true, submittedById: true, notaFileUrl: true, totalAmount: true, activityName: true },
    });
    if (!row) throw new Error('Pengeluaran not found');
    return row;
  }

  private filePath(tenantId: string, projectId: string, kind: 'nota' | 'bukti', originalName: string) {
    const safeName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
    return `${tenantId}/cost/${projectId}/cost-out/${kind}/${Date.now()}_${safeName}`;
  }

  private async removeFiles(urls: (string | null)[]) {
    for (const url of urls) {
      if (!url) continue;
      try {
        await this.storage.remove([this.storage.getFilePathFromPublicUrl(url)]);
      } catch (error) {
        console.error('Failed to remove cost out file:', error);
      }
    }
  }
}
