import { Prisma, type PrismaClient } from '@prisma/client';
import { CostWbsUseCase, type CostWbsActor } from './CostWbsUseCase.js';
import { projectProgress } from './costProgressMath.js';
import { dateOnly, planTotal, projectPlan, scheduleStatus, scheduleWeeks, type SchedulePlan } from './costSchedule.js';

/** Jadwal pengganti satu pekerjaan; `weeks` kosong = jadwalnya dihapus. */
export type CostScheduleItemInput = { wbsItemId: string; weeks: { weekStart: string; percent: number }[] };

const INSERT_CHUNK = 2000;
const D = (value: Prisma.Decimal | string | number) => new Prisma.Decimal(value);
const pct = (value: Prisma.Decimal) => value.toDecimalPlaces(2).toFixed(2);

/** Jadwal tersimpan per pekerjaan, urut minggu. Pemanggil wajib sudah memastikan actor boleh melihat proyeknya. */
export async function loadSchedulePlans(db: Prisma.TransactionClient | PrismaClient, projectId: string) {
  const rows = await db.costScheduleWeek.findMany({
    where: { wbsItem: { projectId } },
    orderBy: { weekStart: 'asc' },
    select: { wbsItemId: true, weekStart: true, percent: true },
  });
  const plans = new Map<string, SchedulePlan[]>();
  for (const row of rows) {
    const plan = plans.get(row.wbsItemId) ?? [];
    plan.push({ weekStart: dateOnly(row.weekStart), percent: row.percent });
    plans.set(row.wbsItemId, plan);
  }
  return plans;
}

/**
 * Schedule Timeline: persentase volume pekerjaan WBS paling bawah per minggu.
 * Hak akses sama dengan WBS (lihat: anggota/pengelola proyek, ubah: cost.planning.manage).
 */
export class CostScheduleUseCase {
  private wbs: CostWbsUseCase;

  constructor(private prisma: PrismaClient, private now: () => Date = () => new Date()) {
    this.wbs = new CostWbsUseCase(prisma);
  }

  async overview(actor: CostWbsActor, projectId: string) {
    const project = await this.findProject(this.prisma, actor, projectId);
    const [tree, plans, reported] = await Promise.all([
      this.wbs.tree(actor, projectId),
      loadSchedulePlans(this.prisma, projectId),
      this.prisma.costProgressReport.groupBy({ by: ['wbsItemId'], where: { projectId }, _sum: { volume: true } }),
    ]);

    const leaves = tree.items.filter((item) => item.isLeaf);
    const progress = projectProgress(leaves, new Map(reported.map((row) => [row.wbsItemId, D(row._sum.volume ?? 0)])));
    const plan = projectPlan(project, leaves, plans);
    const planned = plan.plannedAt(dateOnly(this.now()));

    return {
      project: { id: project.id, name: project.name, startDate: dateOnly(project.startDate), endDate: dateOnly(project.endDate) },
      weeks: scheduleWeeks(dateOnly(project.startDate), dateOnly(project.endDate)),
      items: tree.items.map(({ id, parentId, code, level, isLeaf, description, volume, unit, total }) => ({
        id,
        parentId,
        code,
        level,
        isLeaf,
        description,
        volume,
        unit,
        total,
        weeks: isLeaf ? (plans.get(id) ?? []).map((week) => ({ weekStart: week.weekStart, percent: Number(week.percent) })) : [],
      })),
      summary: {
        progress: pct(progress),
        plannedToday: pct(planned),
        /** SCHEDULE = dari jadwal; IDEAL = kurva ideal karena jadwal belum lengkap. */
        planSource: plan.source,
        status: scheduleStatus(progress, planned),
        itemCount: plan.itemCount,
        incompleteCount: plan.incompleteCount,
      },
    };
  }

  /** Mengganti seluruh jadwal setiap pekerjaan yang dikirim; pekerjaan lain tidak disentuh. */
  async save(actor: CostWbsActor, projectId: string, inputs: CostScheduleItemInput[]) {
    if (!actor.canManage) throw new Error('Unauthorized: tidak boleh mengubah jadwal proyek');
    await this.prisma.$transaction(
      async (tx) => {
        const project = await this.findProject(tx, actor, projectId);
        const items = await tx.costWbsItem.findMany({
          where: { projectId, id: { in: inputs.map((input) => input.wbsItemId) } },
          select: { id: true, description: true, _count: { select: { children: true } } },
        });
        const itemById = new Map(items.map((item) => [item.id, item]));
        const allowed = new Set(scheduleWeeks(dateOnly(project.startDate), dateOnly(project.endDate)).map((week) => week.weekStart));
        for (const input of inputs) {
          const item = itemById.get(input.wbsItemId);
          if (!item) throw new Error('Invalid wbsItemId: pilih pekerjaan WBS proyek ini');
          if (item._count.children > 0) throw new Error(`Invalid wbsItemId: "${item.description}" punya sub-pekerjaan, jadwalkan sub-pekerjaannya`);
          const outside = input.weeks.find((week) => !allowed.has(week.weekStart));
          if (outside) throw new Error(`Invalid weekStart: minggu ${outside.weekStart} di luar tanggal proyek`);
          const total = planTotal(input.weeks);
          if (total.gt(100)) throw new Error(`Invalid percent: total "${item.description}" ${total.toString()}%, maksimal 100%`);
        }
        await tx.costScheduleWeek.deleteMany({ where: { wbsItemId: { in: items.map((item) => item.id) } } });
        const data = inputs.flatMap((input) =>
          input.weeks.map((week) => ({
            wbsItemId: input.wbsItemId,
            weekStart: new Date(`${week.weekStart}T00:00:00Z`),
            percent: week.percent,
            updatedById: actor.userId,
          }))
        );
        for (let index = 0; index < data.length; index += INSERT_CHUNK) {
          await tx.costScheduleWeek.createMany({ data: data.slice(index, index + INSERT_CHUNK) });
        }
      },
      { timeout: 30_000 }
    );
    return this.overview(actor, projectId);
  }

  /** Proyek company sendiri yang boleh dilihat actor; selain itu dianggap tidak ada. */
  private async findProject(db: Prisma.TransactionClient | PrismaClient, actor: CostWbsActor, projectId: string) {
    const project = await db.costProject.findFirst({
      where: { id: projectId, tenantId: actor.tenantId, ...(actor.seeAll ? {} : { members: { some: { userId: actor.userId } } }) },
      select: { id: true, name: true, startDate: true, endDate: true },
    });
    if (!project) throw new Error('Proyek not found');
    return project;
  }
}
