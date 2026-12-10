import { Prisma, type CostTerminCategory, type PrismaClient } from '@prisma/client';
import { localStorage } from '../../infrastructure/storage/localStorage.js';
import { CostWbsUseCase } from './CostWbsUseCase.js';

/** seeAll = cost.projects.manage (semua proyek + hapus laporan orang lain); canCreate = cost.progress.create. */
export type CostProgressActor = { tenantId: string; userId: string; seeAll: boolean; canCreate: boolean };
export type CostProgressInput = { wbsItemId: string; reportDate: Date; volume: number; description: string };
export type CostProgressPhotoFile = { originalname: string; mimetype: string; buffer: Buffer };

type Tx = Prisma.TransactionClient;
type Db = Tx | PrismaClient;
type Leaf = { id: string; volume: string; total: string };

const D = (value: Prisma.Decimal | string | number) => new Prisma.Decimal(value);
const money = (value: Prisma.Decimal) => value.toDecimalPlaces(2).toFixed(2);
const pct = (value: Prisma.Decimal) => value.toDecimalPlaces(2).toFixed(2);
const DAY = 24 * 60 * 60 * 1000;
const MAX_CURVE_POINTS = 120;
const LABEL: Record<CostTerminCategory, string> = { TERMIN: 'Termin', ADENDUM: 'Adendum' };
const dateOnly = (value: Date) => value.toISOString().slice(0, 10);

/**
 * Progres proyek (0–100): rata-rata progres pekerjaan dibobot nilai RAB-nya, atau rata bila RAB masih 0.
 * Pekerjaan bervolume 0 tidak bisa dilaporkan sehingga tidak ikut dihitung.
 */
export function projectProgress(leaves: Leaf[], done: Map<string, Prisma.Decimal>) {
  const measurable = leaves.filter((leaf) => D(leaf.volume).gt(0));
  if (measurable.length === 0) return D(0);
  const totalRab = measurable.reduce((sum, leaf) => sum.add(D(leaf.total)), D(0));
  let weighted = D(0);
  let weights = D(0);
  for (const leaf of measurable) {
    const weight = totalRab.gt(0) ? D(leaf.total) : D(1);
    const ratio = Prisma.Decimal.min((done.get(leaf.id) ?? D(0)).div(D(leaf.volume)), 1);
    weighted = weighted.add(ratio.mul(weight));
    weights = weights.add(weight);
  }
  return weights.gt(0) ? weighted.div(weights).mul(100) : D(0);
}

/** Kurva S ideal (0–100) pada posisi waktu t ∈ [0, 1]. */
export function idealCurve(t: number) {
  const x = Math.min(Math.max(t, 0), 1);
  return (x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x)) * 100;
}

/**
 * Laporan progres lapangan, progres proyek berbobot RAB, realisasi per termin, dan kurva S.
 * Hak akses proyek sama dengan tahap 4–7.
 */
export class CostProgressUseCase {
  private wbs: CostWbsUseCase;

  constructor(private prisma: PrismaClient, private storage: typeof localStorage = localStorage, private now: () => Date = () => new Date()) {
    this.wbs = new CostWbsUseCase(prisma);
  }

  async overview(actor: CostProgressActor, projectId: string) {
    const project = await this.findProject(this.prisma, actor, projectId);
    const [tree, reports, termins] = await Promise.all([
      this.wbs.tree(this.wbsActor(actor), projectId),
      this.prisma.costProgressReport.findMany({
        where: { projectId },
        orderBy: [{ reportDate: 'asc' }, { createdAt: 'asc' }],
        select: { wbsItemId: true, reportDate: true, volume: true },
      }),
      this.prisma.costTermin.findMany({
        where: { projectId },
        orderBy: [{ category: 'asc' }, { sequence: 'asc' }, { createdAt: 'asc' }],
        select: { id: true, category: true, progressPercent: true, allocations: { select: { wbsItemId: true, volume: true } } },
      }),
    ]);

    const leaves = tree.items.filter((item) => item.isLeaf);
    const done = new Map<string, Prisma.Decimal>();
    for (const report of reports) done.set(report.wbsItemId, (done.get(report.wbsItemId) ?? D(0)).add(D(report.volume)));
    const progress = projectProgress(leaves, done);

    const items = leaves.map((leaf) => {
      const volume = D(leaf.volume);
      const reported = done.get(leaf.id) ?? D(0);
      return {
        id: leaf.id,
        code: leaf.code,
        description: leaf.description,
        unit: leaf.unit,
        volume: volume.toFixed(3),
        total: leaf.total,
        done: reported.toFixed(3),
        remaining: Prisma.Decimal.max(volume.sub(reported), 0).toFixed(3),
        percent: pct(volume.gt(0) ? Prisma.Decimal.min(reported.div(volume), 1).mul(100) : D(0)),
      };
    });

    const curve = this.curve(project.startDate, project.endDate, leaves, reports);
    const today = dateOnly(this.now());
    const plannedToday = this.plannedAt(project.startDate, project.endDate, today);

    return {
      project: {
        id: project.id,
        name: project.name,
        startDate: dateOnly(project.startDate),
        endDate: dateOnly(project.endDate),
        isTerminByProgress: project.isTerminByProgress,
      },
      summary: {
        progress: pct(progress),
        plannedToday: pct(D(plannedToday)),
        /** Aktual dikurangi rencana ideal hari ini; minus berarti terlambat. */
        deviation: pct(progress.sub(D(plannedToday))),
        lastReportDate: reports.length ? dateOnly(reports[reports.length - 1]!.reportDate) : null,
        reportCount: reports.length,
        itemCount: leaves.length,
        completedItems: items.filter((item) => D(item.volume).gt(0) && D(item.remaining).eq(0)).length,
      },
      items,
      termins: this.terminRealization(termins, leaves, done, progress, project.isTerminByProgress),
      curve,
    };
  }

  /** Riwayat laporan terbaru di atas, beserta foto. */
  async reports(actor: CostProgressActor, projectId: string) {
    await this.findProject(this.prisma, actor, projectId);
    const [rows, tree] = await Promise.all([
      this.prisma.costProgressReport.findMany({
        where: { projectId },
        orderBy: [{ reportDate: 'desc' }, { createdAt: 'desc' }],
        take: 500,
        select: {
          id: true,
          reportDate: true,
          volume: true,
          description: true,
          createdAt: true,
          wbsItemId: true,
          wbsItem: { select: { description: true, unit: true } },
          reportedBy: { select: { id: true, name: true } },
          photos: { orderBy: { sortOrder: 'asc' }, select: { id: true, fileName: true, fileUrl: true, fileType: true } },
        },
      }),
      this.wbs.tree(this.wbsActor(actor), projectId),
    ]);
    const codes = new Map(tree.items.map((item) => [item.id, item.code]));
    return {
      reports: rows.map((row) => ({
        id: row.id,
        reportDate: dateOnly(row.reportDate),
        volume: D(row.volume).toFixed(3),
        description: row.description,
        createdAt: row.createdAt,
        wbsItem: { id: row.wbsItemId, code: codes.get(row.wbsItemId) ?? null, description: row.wbsItem.description, unit: row.wbsItem.unit },
        reportedBy: row.reportedBy,
        photos: row.photos,
        canDelete: actor.canCreate && (actor.seeAll || row.reportedBy?.id === actor.userId),
      })),
    };
  }

  async create(actor: CostProgressActor, projectId: string, input: CostProgressInput, photos: CostProgressPhotoFile[]) {
    if (!actor.canCreate) throw new Error('Unauthorized: tidak boleh mencatat progres');
    await this.findProject(this.prisma, actor, projectId);

    const urls: string[] = [];
    try {
      const stamp = Date.now();
      for (const [index, photo] of photos.entries()) {
        const safeName = photo.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
        const filePath = `${actor.tenantId}/cost/${projectId}/progress/${stamp}_${index}_${safeName}`;
        await this.storage.upload(filePath, photo.buffer);
        urls.push(this.storage.getPublicUrl(filePath).publicUrl);
      }
      await this.prisma.$transaction(async (tx) => {
        const project = await this.findProject(tx, actor, projectId);
        if (dateOnly(input.reportDate) < dateOnly(project.startDate)) {
          throw new Error(`Invalid reportDate: tidak boleh sebelum tanggal mulai proyek (${dateOnly(project.startDate)})`);
        }
        const item = await tx.costWbsItem.findFirst({
          where: { id: input.wbsItemId, projectId },
          select: { id: true, description: true, volume: true, _count: { select: { children: true } } },
        });
        if (!item) throw new Error('Invalid wbsItemId: pilih pekerjaan WBS proyek ini');
        if (item._count.children > 0) throw new Error('Invalid wbsItemId: pilih pekerjaan paling bawah');
        if (!D(item.volume).gt(0)) throw new Error(`Invalid wbsItemId: volume "${item.description}" masih 0`);
        const { _sum } = await tx.costProgressReport.aggregate({ where: { wbsItemId: item.id }, _sum: { volume: true } });
        const remaining = D(item.volume).sub(D(_sum.volume ?? 0));
        if (D(input.volume).gt(remaining)) {
          throw new Error(`Invalid volume: melebihi sisa volume ${Prisma.Decimal.max(remaining, 0).toFixed(3)}`);
        }
        await tx.costProgressReport.create({
          data: {
            projectId,
            wbsItemId: item.id,
            reportDate: input.reportDate,
            volume: input.volume,
            description: input.description,
            reportedById: actor.userId,
            photos: {
              create: photos.map((photo, index) => ({ fileName: photo.originalname, fileUrl: urls[index]!, fileType: photo.mimetype, sortOrder: index })),
            },
          },
        });
        await this.saveProgress(tx, actor, projectId);
      });
    } catch (error) {
      await this.removeFiles(urls);
      throw error;
    }
    return this.overview(actor, projectId);
  }

  /** Pelapor sendiri atau pengelola proyek; foto ikut terhapus dan progres proyek dihitung ulang. */
  async remove(actor: CostProgressActor, projectId: string, reportId: string) {
    if (!actor.canCreate) throw new Error('Unauthorized: tidak boleh menghapus laporan progres');
    await this.findProject(this.prisma, actor, projectId);
    const report = await this.prisma.costProgressReport.findFirst({
      where: { id: reportId, projectId },
      select: { id: true, reportedById: true, photos: { select: { fileUrl: true } } },
    });
    if (!report) throw new Error('Laporan progres not found');
    if (!actor.seeAll && report.reportedById !== actor.userId) throw new Error('Unauthorized: hanya pelapor atau pengelola proyek yang bisa menghapus');
    await this.prisma.$transaction(async (tx) => {
      await tx.costProgressReport.delete({ where: { id: reportId } });
      await this.saveProgress(tx, actor, projectId);
    });
    await this.removeFiles(report.photos.map((photo) => photo.fileUrl));
    return this.overview(actor, projectId);
  }

  /** Menyimpan progres proyek terbaru ke kolom `progress` (dibaca di daftar/detail proyek). */
  private async saveProgress(tx: Tx, actor: CostProgressActor, projectId: string) {
    const tree = await new CostWbsUseCase(tx as unknown as PrismaClient).tree(this.wbsActor(actor), projectId);
    const sums = await tx.costProgressReport.groupBy({ by: ['wbsItemId'], where: { projectId }, _sum: { volume: true } });
    const done = new Map(sums.map((row) => [row.wbsItemId, D(row._sum.volume ?? 0)]));
    const progress = projectProgress(tree.items.filter((item) => item.isLeaf), done);
    await tx.costProject.update({ where: { id: projectId }, data: { progress: progress.toDecimalPlaces(2) } });
  }

  /**
   * Volume dilaporkan setiap pekerjaan diisikan ke alokasi termin berurutan.
   * Nilai = volume ÷ volume pekerjaan × nilai RAB pekerjaan.
   */
  private terminRealization(
    termins: { id: string; category: CostTerminCategory; progressPercent: Prisma.Decimal | null; allocations: { wbsItemId: string; volume: Prisma.Decimal }[] }[],
    leaves: Leaf[],
    done: Map<string, Prisma.Decimal>,
    progress: Prisma.Decimal,
    byProgress: boolean
  ) {
    const leafById = new Map(leaves.map((leaf) => [leaf.id, leaf]));
    const left = new Map([...done.entries()].map(([id, volume]) => [id, volume]));
    const numbers: Record<CostTerminCategory, number> = { TERMIN: 0, ADENDUM: 0 };
    return termins.map((termin) => {
      const number = ++numbers[termin.category];
      let plannedValue = D(0);
      let doneValue = D(0);
      for (const allocation of termin.allocations) {
        const leaf = leafById.get(allocation.wbsItemId);
        if (!leaf || !D(leaf.volume).gt(0)) continue;
        const unitValue = D(leaf.total).div(D(leaf.volume));
        const filled = Prisma.Decimal.min(D(allocation.volume), left.get(leaf.id) ?? D(0));
        left.set(leaf.id, (left.get(leaf.id) ?? D(0)).sub(filled));
        plannedValue = plannedValue.add(D(allocation.volume).mul(unitValue));
        doneValue = doneValue.add(filled.mul(unitValue));
      }
      const percent = termin.progressPercent === null ? null : D(termin.progressPercent);
      return {
        id: termin.id,
        category: termin.category,
        label: `${LABEL[termin.category]} ${number}`,
        progressPercent: percent === null ? null : pct(percent),
        plannedValue: money(plannedValue),
        doneValue: money(doneValue),
        percent: pct(plannedValue.gt(0) ? doneValue.div(plannedValue).mul(100) : D(0)),
        readyToBill: byProgress && termin.category === 'TERMIN' && percent !== null && progress.gte(percent),
      };
    });
  }

  private plannedAt(start: Date, end: Date, date: string) {
    const span = end.getTime() - start.getTime();
    if (span <= 0) return date >= dateOnly(end) ? 100 : 0;
    return idealCurve((new Date(`${date}T00:00:00Z`).getTime() - start.getTime()) / span);
  }

  /**
   * Titik kurva S dari tanggal mulai sampai selesai (diperpanjang sampai hari ini bila proyek terlambat).
   * Jarak titik minimal 7 hari dan paling banyak 120 titik; garis aktual berhenti di hari ini.
   */
  private curve(start: Date, end: Date, leaves: Leaf[], reports: { wbsItemId: string; reportDate: Date; volume: Prisma.Decimal }[]) {
    const today = dateOnly(this.now());
    const startTime = new Date(`${dateOnly(start)}T00:00:00Z`).getTime();
    const lastTime = Math.max(new Date(`${dateOnly(end)}T00:00:00Z`).getTime(), Math.min(new Date(`${today}T00:00:00Z`).getTime(), startTime + 3650 * DAY));
    const days = Math.max(Math.round((lastTime - startTime) / DAY), 0);
    const step = Math.max(7, Math.ceil(days / MAX_CURVE_POINTS));
    const dates: string[] = [];
    for (let offset = 0; offset < days; offset += step) dates.push(dateOnly(new Date(startTime + offset * DAY)));
    dates.push(dateOnly(new Date(lastTime)));

    const done = new Map<string, Prisma.Decimal>();
    let index = 0;
    return dates.map((date) => {
      while (index < reports.length && dateOnly(reports[index]!.reportDate) <= date) {
        const report = reports[index++]!;
        done.set(report.wbsItemId, (done.get(report.wbsItemId) ?? D(0)).add(D(report.volume)));
      }
      return {
        date,
        planned: Number(this.plannedAt(start, end, date).toFixed(2)),
        actual: date <= today ? Number(projectProgress(leaves, done).toFixed(2)) : null,
      };
    });
  }

  private wbsActor(actor: CostProgressActor) {
    return { tenantId: actor.tenantId, userId: actor.userId, seeAll: actor.seeAll, canManage: false };
  }

  private async findProject(db: Db, actor: CostProgressActor, projectId: string) {
    const project = await db.costProject.findFirst({
      where: { id: projectId, tenantId: actor.tenantId, ...(actor.seeAll ? {} : { members: { some: { userId: actor.userId } } }) },
      select: { id: true, name: true, startDate: true, endDate: true, isTerminByProgress: true },
    });
    if (!project) throw new Error('Proyek not found');
    return project;
  }

  private async removeFiles(urls: string[]) {
    for (const url of urls) {
      try {
        await this.storage.remove([this.storage.getFilePathFromPublicUrl(url)]);
      } catch (error) {
        console.error('Failed to remove progress photo:', error);
      }
    }
  }
}
