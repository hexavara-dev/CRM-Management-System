import { Prisma, type CostProjectStatus, type PrismaClient } from '@prisma/client';
import { accountMovements } from '../finance/financeBalances.js';
import { projectProgress } from './CostProgressUseCase.js';

/** seeAll = cost.projects.manage (semua proyek company); canViewFinance = cost.finance.view (kartu saldo kas & bank). */
export type CostDashboardActor = { tenantId: string; userId: string; seeAll: boolean; canViewFinance: boolean };
/** month: YYYY-MM untuk kartu realisasi, kategori, dan top cost (null = semua periode). year: grafik tren. */
export type CostDashboardFilters = { month: string | null; year: number };

const D = (value: Prisma.Decimal | string | number) => new Prisma.Decimal(value);
const ZERO = D(0);
const money = (value: Prisma.Decimal) => value.toDecimalPlaces(2).toFixed(2);
const pct = (value: Prisma.Decimal) => value.toDecimalPlaces(2).toFixed(2);
const STATUSES: CostProjectStatus[] = ['CANCELED', 'CLOSED', 'HOLD', 'ONGOING', 'MAINTENANCE', 'FINISH'];
const TOP_PROJECTS = 3;
const PROGRESS_PROJECTS = 5;

/**
 * Ringkasan Cost Management lintas proyek yang bisa dilihat user. Realisasi = Cost Out Disetujui,
 * request = Cost Out Menunggu/Diproses; keduanya memakai tanggal transaksi Cost Out.
 */
export class CostDashboardUseCase {
  constructor(private prisma: PrismaClient) {}

  async overview(actor: CostDashboardActor, filters: CostDashboardFilters) {
    const projectWhere: Prisma.CostProjectWhereInput = {
      tenantId: actor.tenantId,
      ...(actor.seeAll ? {} : { members: { some: { userId: actor.userId } } }),
    };
    const projects = await this.prisma.costProject.findMany({
      where: projectWhere,
      select: { id: true, name: true, budget: true, status: true, updatedAt: true },
    });
    const projectIds = projects.map((project) => project.id);
    const period = this.period(filters.month);
    const scoped = { projectId: { in: projectIds } };

    const [realization, request, allTimeByProject, periodByProject, categoryRows, yearRows, finance] = await Promise.all([
      this.prisma.costOut.aggregate({ where: { ...scoped, status: 'APPROVED', ...period }, _sum: { totalAmount: true } }),
      this.prisma.costOut.aggregate({ where: { ...scoped, status: { in: ['PENDING', 'IN_REVIEW'] }, ...period }, _sum: { totalAmount: true }, _count: { _all: true } }),
      this.prisma.costOut.groupBy({ by: ['projectId'], where: { ...scoped, status: 'APPROVED' }, _sum: { totalAmount: true } }),
      this.prisma.costOut.groupBy({ by: ['projectId'], where: { ...scoped, status: 'APPROVED', ...period }, _sum: { totalAmount: true } }),
      this.prisma.costOutItem.groupBy({ by: ['categoryId'], where: { costOut: { ...scoped, status: 'APPROVED', ...period } }, _sum: { total: true } }),
      this.prisma.costOut.findMany({
        where: { ...scoped, status: 'APPROVED', transactionDate: { gte: new Date(Date.UTC(filters.year, 0, 1)), lt: new Date(Date.UTC(filters.year + 1, 0, 1)) } },
        select: { transactionDate: true, totalAmount: true },
      }),
      actor.canViewFinance ? this.financeBalance(actor.tenantId) : Promise.resolve(null),
    ]);

    const budget = projects.filter((project) => project.status !== 'CANCELED').reduce((sum, project) => sum.add(D(project.budget)), ZERO);
    const realized = realization._sum.totalAmount ?? ZERO;
    const difference = budget.sub(realized);

    const categoryNames = new Map(
      (await this.prisma.costCategory.findMany({ where: { id: { in: categoryRows.map((row) => row.categoryId) } }, select: { id: true, name: true } })).map((row) => [row.id, row.name]),
    );
    const categoryTotal = categoryRows.reduce((sum, row) => sum.add(row._sum.total ?? ZERO), ZERO);
    const categories = categoryRows
      .map((row) => ({ id: row.categoryId, name: categoryNames.get(row.categoryId) ?? '-', amount: row._sum.total ?? ZERO }))
      .sort((a, b) => b.amount.comparedTo(a.amount))
      .map((row) => ({ ...row, amount: money(row.amount), percent: pct(categoryTotal.gt(0) ? row.amount.div(categoryTotal).mul(100) : ZERO) }));

    const byId = new Map(projects.map((project) => [project.id, project]));
    const spentAllTime = new Map(allTimeByProject.map((row) => [row.projectId, row._sum.totalAmount ?? ZERO]));
    const topProjects = periodByProject
      .map((row) => ({ project: byId.get(row.projectId)!, amount: row._sum.totalAmount ?? ZERO }))
      .filter((row) => row.project)
      .sort((a, b) => b.amount.comparedTo(a.amount))
      .slice(0, TOP_PROJECTS)
      .map(({ project, amount }) => ({
        id: project.id,
        name: project.name,
        amount: money(amount),
        budget: money(D(project.budget)),
        /** Budget proyek dikurangi seluruh realisasinya; minus berarti melebihi budget. */
        remainingBudget: money(D(project.budget).sub(spentAllTime.get(project.id) ?? ZERO)),
      }));

    const trend = Array.from({ length: 12 }, () => ZERO);
    for (const row of yearRows) trend[row.transactionDate.getUTCMonth()] = trend[row.transactionDate.getUTCMonth()]!.add(D(row.totalAmount));

    const statusCounts = STATUSES.map((status) => ({ status, count: projects.filter((project) => project.status === status).length }));

    return {
      period: { month: filters.month, year: filters.year },
      summary: {
        budget: money(budget),
        realization: money(realized),
        request: money(request._sum.totalAmount ?? ZERO),
        requestCount: request._count._all,
        difference: money(difference),
        differencePercent: pct(budget.gt(0) ? difference.div(budget).mul(100) : ZERO),
        financeBalance: finance ? money(finance) : null,
      },
      categories,
      topProjects,
      progress: await this.ongoingProgress(projects.filter((project) => project.status === 'ONGOING')),
      trend: trend.map((value, index) => ({ month: index + 1, amount: money(value) })),
      statusCounts,
      projectCount: projects.length,
    };
  }

  private period(month: string | null): Prisma.CostOutWhereInput {
    if (!month) return {};
    const [year, monthNumber] = month.split('-').map(Number) as [number, number];
    return { transactionDate: { gte: new Date(Date.UTC(year, monthNumber - 1, 1)), lt: new Date(Date.UTC(year, monthNumber, 1)) } };
  }

  /** Progres fisik proyek berjalan (dibobot RAB) dan jumlah pekerjaan paling bawah yang sudah selesai. */
  private async ongoingProgress(projects: { id: string; name: string; updatedAt: Date }[]) {
    const picked = [...projects].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()).slice(0, PROGRESS_PROJECTS);
    if (!picked.length) return [];
    const ids = picked.map((project) => project.id);
    const [items, reports] = await Promise.all([
      this.prisma.costWbsItem.findMany({
        where: { projectId: { in: ids } },
        select: { id: true, projectId: true, volume: true, _count: { select: { children: true } }, costs: { select: { unitCost: true } } },
      }),
      this.prisma.costProgressReport.groupBy({ by: ['wbsItemId'], where: { projectId: { in: ids } }, _sum: { volume: true } }),
    ]);
    const done = new Map(reports.map((row) => [row.wbsItemId, row._sum.volume ?? ZERO]));
    return picked.map((project) => {
      const leaves = items
        .filter((item) => item.projectId === project.id && item._count.children === 0)
        .map((item) => ({
          id: item.id,
          volume: D(item.volume).toFixed(3),
          total: money(item.costs.reduce((sum, cost) => sum.add(D(cost.unitCost)), ZERO).mul(D(item.volume))),
        }));
      const measurable = leaves.filter((leaf) => D(leaf.volume).gt(0));
      return {
        id: project.id,
        name: project.name,
        completedItems: measurable.filter((leaf) => (done.get(leaf.id) ?? ZERO).gte(D(leaf.volume))).length,
        itemCount: measurable.length,
        percent: pct(projectProgress(leaves, done)),
      };
    });
  }

  private async financeBalance(tenantId: string) {
    const accounts = await this.prisma.financeAccount.findMany({ where: { tenantId, isActive: true }, select: { id: true, openingBalance: true } });
    if (!accounts.length) return ZERO;
    const movements = await accountMovements(this.prisma, tenantId, accounts.map((account) => account.id));
    return accounts.reduce((sum, account) => sum.add(account.openingBalance).add(movements.get(account.id) ?? ZERO), ZERO);
  }
}
