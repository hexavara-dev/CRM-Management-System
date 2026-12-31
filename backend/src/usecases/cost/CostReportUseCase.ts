import { Prisma, type PrismaClient } from '@prisma/client';
import { contractValueOf } from './costContract.js';
import { costLimitOf, CostWbsUseCase } from './CostWbsUseCase.js';

/** seeAll = cost.projects.manage (semua proyek company); selain itu hanya proyek tempat user menjadi anggota. */
export type CostReportActor = { tenantId: string; userId: string; seeAll: boolean };

type Db = Prisma.TransactionClient | PrismaClient;
type Amounts = { actual: Prisma.Decimal; pending: Prisma.Decimal };

const D = (value: Prisma.Decimal | string | number) => new Prisma.Decimal(value);
const money = (value: Prisma.Decimal) => value.toDecimalPlaces(2).toFixed(2);
const PENDING = ['PENDING', 'IN_REVIEW'] as const;

/**
 * Angka pembanding anggaran: `rab` = nilai WBS (RAB/RAP), `limit` = batas biaya aktual (RAB dipotong margin).
 * Sisa, pemakaian (%), dan tanda melebihi dihitung terhadap `limit`; melebihi hanya peringatan, tidak memblokir.
 */
export function compare(rab: Prisma.Decimal, actual: Prisma.Decimal, pending: Prisma.Decimal, marginPercent: Prisma.Decimal = D(0)) {
  const limit = costLimitOf(rab, marginPercent);
  return {
    rab: money(rab),
    limit: money(limit),
    actual: money(actual),
    pending: money(pending),
    remaining: money(limit.sub(actual)),
    usage: limit.gt(0) ? money(actual.div(limit).mul(100)) : null,
    overBudget: actual.gt(limit),
  };
}

const zero = (): Amounts => ({ actual: D(0), pending: D(0) });
const add = (map: Map<string, Amounts>, key: string, approved: boolean, value: Prisma.Decimal) => {
  const row = map.get(key) ?? zero();
  if (approved) row.actual = row.actual.add(value);
  else row.pending = row.pending.add(value);
  map.set(key, row);
};

/**
 * Cost report: RAB vs biaya aktual (pengeluaran APPROVED) per kategori CBS dan per pekerjaan WBS.
 * Pengeluaran PENDING/IN_REVIEW ditampilkan terpisah sebagai "menunggu"; REJECTED diabaikan.
 */
export class CostReportUseCase {
  private wbs: CostWbsUseCase;

  constructor(private prisma: PrismaClient) {
    this.wbs = new CostWbsUseCase(prisma);
  }

  async overview(actor: CostReportActor, projectId: string) {
    const project = await this.findProject(this.prisma, actor, projectId);
    const [tree, outItems, contractValue, costIn] = await Promise.all([
      this.wbs.tree(this.wbsActor(actor), projectId),
      this.prisma.costOutItem.findMany({
        where: { costOut: { projectId, status: { in: ['APPROVED', ...PENDING] } } },
        select: { categoryId: true, total: true, category: { select: { id: true, name: true, costType: true } }, costOut: { select: { wbsItemId: true, status: true } } },
      }),
      contractValueOf(this.prisma, projectId, project.budget),
      this.prisma.costIn.aggregate({ where: { projectId }, _sum: { amount: true } }),
    ]);

    const byCategory = new Map<string, Amounts>();
    const byItem = new Map<string, Amounts>();
    const extraCategories = new Map<string, { id: string; name: string; costType: string }>();
    for (const row of outItems) {
      const approved = row.costOut.status === 'APPROVED';
      add(byCategory, row.categoryId, approved, D(row.total));
      if (row.costOut.wbsItemId) add(byItem, row.costOut.wbsItemId, approved, D(row.total));
      extraCategories.set(row.categoryId, row.category);
    }

    // Kategori proyek, ditambah kategori yang dipakai pengeluaran tetapi sudah tidak dipilih di proyek.
    const categories = tree.categories.map((category) => ({ id: category.id, name: category.name, costType: category.costType as string, rab: D(category.total) }));
    for (const [id, category] of extraCategories) if (!categories.some((row) => row.id === id)) categories.push({ ...category, rab: D(0) });

    // Pohon WBS: induk = jumlah anak (baris pre-order, jadi dijumlahkan dari bawah ke atas).
    const itemAmounts = new Map(tree.items.map((item) => [item.id, { ...(byItem.get(item.id) ?? zero()) }]));
    for (const item of [...tree.items].reverse()) {
      if (!item.parentId) continue;
      const parent = itemAmounts.get(item.parentId)!;
      const own = itemAmounts.get(item.id)!;
      parent.actual = parent.actual.add(own.actual);
      parent.pending = parent.pending.add(own.pending);
    }
    const done = await this.prisma.costProgressReport.groupBy({ by: ['wbsItemId'], where: { projectId }, _sum: { volume: true } });
    const doneMap = new Map(done.map((row) => [row.wbsItemId, D(row._sum.volume ?? 0)]));

    const totalRab = D(tree.summary.totalRab);
    const margin = D(tree.project.marginPercent);
    const actual = categories.reduce((sum, row) => sum.add(byCategory.get(row.id)?.actual ?? D(0)), D(0));
    const pending = categories.reduce((sum, row) => sum.add(byCategory.get(row.id)?.pending ?? D(0)), D(0));
    const budget = D(project.budget);
    // Perubahan nilai kontrak dari adendum terhadap anggaran.
    const adendumTotal = contractValue.sub(budget);

    return {
      project: { id: project.id, name: project.name, budgetType: tree.project.budgetType, marginPercent: tree.project.marginPercent },
      summary: {
        budget: money(budget),
        adendum: money(adendumTotal),
        contractValue: money(contractValue),
        costIn: money(D(costIn._sum.amount ?? 0)),
        progress: money(D(project.progress)),
        ...compare(totalRab, actual, pending, margin),
      },
      categories: categories.map((row) => {
        const amounts = byCategory.get(row.id) ?? zero();
        return { id: row.id, name: row.name, costType: row.costType, ...compare(row.rab, amounts.actual, amounts.pending, margin) };
      }),
      items: tree.items.map((item) => {
        const amounts = itemAmounts.get(item.id)!;
        const volume = D(item.volume);
        return {
          id: item.id,
          parentId: item.parentId,
          code: item.code,
          level: item.level,
          isLeaf: item.isLeaf,
          description: item.description,
          volume: item.volume,
          unit: item.unit,
          progress: item.isLeaf && volume.gt(0) ? money(Prisma.Decimal.min((doneMap.get(item.id) ?? D(0)).div(volume).mul(100), 100)) : null,
          ...compare(D(item.total), amounts.actual, amounts.pending, margin),
        };
      }),
    };
  }

  /** Rincian satu pekerjaan paling bawah: RAB vs aktual per kategori dan pengeluaran yang disetujui. */
  async itemDetail(actor: CostReportActor, projectId: string, wbsItemId: string) {
    await this.findProject(this.prisma, actor, projectId);
    const tree = await this.wbs.tree(this.wbsActor(actor), projectId);
    const item = tree.items.find((row) => row.id === wbsItemId);
    if (!item) throw new Error('Pekerjaan not found');
    if (!item.isLeaf) throw new Error('Invalid: pilih pekerjaan paling bawah');

    const outs = await this.prisma.costOut.findMany({
      where: { projectId, wbsItemId, status: { in: ['APPROVED', ...PENDING] } },
      orderBy: [{ transactionDate: 'desc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        activityName: true,
        transactionDate: true,
        totalAmount: true,
        status: true,
        notaFileUrl: true,
        vendor: { select: { name: true } },
        items: { select: { categoryId: true, total: true, category: { select: { name: true } } } },
      },
    });

    const byCategory = new Map<string, Amounts>();
    const names = new Map(tree.categories.map((category) => [category.id, category.name]));
    for (const out of outs) {
      for (const row of out.items) {
        add(byCategory, row.categoryId, out.status === 'APPROVED', D(row.total));
        if (!names.has(row.categoryId)) names.set(row.categoryId, row.category.name);
      }
    }
    const rab = new Map(item.costs.map((cost) => [cost.categoryId, D(cost.total)]));
    const categoryIds = [...new Set([...rab.keys(), ...byCategory.keys()])];
    const actual = [...byCategory.values()].reduce((sum, row) => sum.add(row.actual), D(0));
    const pending = [...byCategory.values()].reduce((sum, row) => sum.add(row.pending), D(0));
    const margin = D(tree.project.marginPercent);

    return {
      item: { id: item.id, code: item.code, description: item.description, volume: item.volume, unit: item.unit, ...compare(D(item.total), actual, pending, margin) },
      categories: categoryIds.map((id) => {
        const amounts = byCategory.get(id) ?? zero();
        return { id, name: names.get(id) ?? '-', ...compare(rab.get(id) ?? D(0), amounts.actual, amounts.pending, margin) };
      }),
      costOuts: outs
        .filter((out) => out.status === 'APPROVED')
        .map((out) => ({
          id: out.id,
          activityName: out.activityName,
          transactionDate: out.transactionDate.toISOString().slice(0, 10),
          vendorName: out.vendor?.name ?? null,
          totalAmount: money(D(out.totalAmount)),
          notaFileUrl: out.notaFileUrl,
        })),
    };
  }

  private wbsActor(actor: CostReportActor) {
    return { tenantId: actor.tenantId, userId: actor.userId, seeAll: actor.seeAll, canManage: false };
  }

  private async findProject(db: Db, actor: CostReportActor, projectId: string) {
    const project = await db.costProject.findFirst({
      where: { id: projectId, tenantId: actor.tenantId, ...(actor.seeAll ? {} : { members: { some: { userId: actor.userId } } }) },
      select: { id: true, name: true, budget: true, progress: true },
    });
    if (!project) throw new Error('Proyek not found');
    return project;
  }
}
