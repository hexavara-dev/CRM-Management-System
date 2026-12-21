import { Prisma } from '@prisma/client';
import { idealPlannedAt, type ProgressLeaf } from './costProgressMath.js';

/** Perhitungan Schedule Timeline. Semua tanggal berupa YYYY-MM-DD (UTC) agar tidak bergeser zona waktu. */

export type ScheduleWeek = {
  /** Senin; kunci penyimpanan. */
  weekStart: string;
  /** Awal dan akhir minggu setelah dipotong tanggal proyek. */
  start: string;
  end: string;
  /** Bulan (YYYY-MM) dari hari pertama minggu setelah dipotong. */
  month: string;
};
export type SchedulePlan = { weekStart: string; percent: Prisma.Decimal | string | number };
export type ScheduleStatus = 'ON_TRACK' | 'LATE' | 'FINISHED';

/** Batas tertinggal dari rencana (poin persen) yang masih dianggap On Track. */
export const ON_TRACK_TOLERANCE = 5;

const DAY = 24 * 60 * 60 * 1000;
const D = (value: Prisma.Decimal | string | number) => new Prisma.Decimal(value);
const time = (date: string) => new Date(`${date}T00:00:00Z`).getTime();
const toDate = (value: number) => new Date(value).toISOString().slice(0, 10);

export const dateOnly = (value: Date) => value.toISOString().slice(0, 10);

/** Senin dari minggu yang memuat tanggal ini. */
export function mondayOf(date: string) {
  const day = (new Date(time(date)).getUTCDay() + 6) % 7;
  return toDate(time(date) - day * DAY);
}

/** Minggu Senin–Minggu sepanjang proyek; minggu pertama dan terakhir dipotong tanggal proyek. */
export function scheduleWeeks(projectStart: string, projectEnd: string): ScheduleWeek[] {
  const weeks: ScheduleWeek[] = [];
  for (let monday = time(mondayOf(projectStart)); monday <= time(projectEnd); monday += 7 * DAY) {
    const start = toDate(Math.max(monday, time(projectStart)));
    const end = toDate(Math.min(monday + 6 * DAY, time(projectEnd)));
    weeks.push({ weekStart: toDate(monday), start, end, month: start.slice(0, 7) });
  }
  return weeks;
}

/** Jumlah persentase satu pekerjaan. */
export const planTotal = (plan: SchedulePlan[]) => plan.reduce((sum, week) => sum.add(D(week.percent)), D(0));

/** Persentase pekerjaan yang direncanakan selesai sampai akhir tanggal ini; minggu berjalan sebanding harinya. */
export function plannedPercentAt(plan: SchedulePlan[], weeks: Map<string, ScheduleWeek>, date: string) {
  return plan.reduce((sum, { weekStart, percent }) => {
    const week = weeks.get(weekStart);
    if (!week || date < week.start) return sum;
    if (date >= week.end) return sum.add(D(percent));
    const days = (time(week.end) - time(week.start)) / DAY + 1;
    const passed = (time(date) - time(week.start)) / DAY + 1;
    return sum.add(D(percent).mul(passed).div(days));
  }, D(0));
}

/**
 * Jadwal seluruh proyek: persentase per minggu, dibobot sama dengan progres aktual (projectProgress).
 * Digabung sekali agar kurva S tidak menghitung ulang setiap pekerjaan di setiap titik.
 */
function combinePlans(leaves: ProgressLeaf[], plans: Map<string, SchedulePlan[]>): SchedulePlan[] {
  const value = leaves.reduce((sum, leaf) => sum.add(D(leaf.total)), D(0));
  const total = value.gt(0) ? value : D(leaves.length);
  const byWeek = new Map<string, Prisma.Decimal>();
  for (const leaf of leaves) {
    const weight = value.gt(0) ? D(leaf.total) : D(1);
    for (const { weekStart, percent } of plans.get(leaf.id) ?? []) byWeek.set(weekStart, (byWeek.get(weekStart) ?? D(0)).add(D(percent).mul(weight)));
  }
  return [...byWeek].map(([weekStart, sum]) => ({ weekStart, percent: sum.div(total) }));
}

/**
 * Rencana progres proyek. Memakai jadwal hanya bila semua pekerjaan bervolume sudah terjadwal 100%;
 * jadwal yang belum lengkap membuat rencana terlalu rendah, jadi selain itu dipakai kurva ideal.
 */
export function projectPlan(project: { startDate: Date; endDate: Date }, leaves: ProgressLeaf[], plans: Map<string, SchedulePlan[]>) {
  const measurable = leaves.filter((leaf) => D(leaf.volume).gt(0));
  const incomplete = measurable.filter((leaf) => !planTotal(plans.get(leaf.id) ?? []).eq(100)).length;
  const source: 'SCHEDULE' | 'IDEAL' = measurable.length > 0 && incomplete === 0 ? 'SCHEDULE' : 'IDEAL';
  const combined = source === 'SCHEDULE' ? combinePlans(measurable, plans) : [];
  const weeks = new Map(scheduleWeeks(dateOnly(project.startDate), dateOnly(project.endDate)).map((week) => [week.weekStart, week]));
  return {
    source,
    /** Pekerjaan bervolume, dan yang totalnya belum 100%. */
    itemCount: measurable.length,
    incompleteCount: incomplete,
    plannedAt: (date: string) => (source === 'SCHEDULE' ? plannedPercentAt(combined, weeks, date) : D(idealPlannedAt(project.startDate, project.endDate, date))),
  };
}

export function scheduleStatus(progress: Prisma.Decimal, planned: Prisma.Decimal): ScheduleStatus {
  if (progress.gte(100)) return 'FINISHED';
  return progress.gte(planned.sub(ON_TRACK_TOLERANCE)) ? 'ON_TRACK' : 'LATE';
}
