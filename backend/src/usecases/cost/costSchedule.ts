import { Prisma } from '@prisma/client';
import { idealPlannedAt, type ProgressLeaf } from './costProgressMath.js';

/** Perhitungan Schedule Timeline. Semua tanggal berupa YYYY-MM-DD (UTC) agar tidak bergeser zona waktu. */

export type ScheduleWeek = {
  /** Awal minggu kalender: Senin, atau tanggal 1 bila bulan dimulai di tengah minggu. Kunci penyimpanan. */
  weekStart: string;
  /** Minggu ke-berapa di bulannya (1 = minggu yang memuat tanggal 1). */
  index: number;
  /** Awal dan akhir minggu setelah dipotong tanggal proyek. */
  start: string;
  end: string;
  /** Bulan (YYYY-MM); minggu tidak pernah melewati pergantian bulan. */
  month: string;
};
export type SchedulePlan = { weekStart: string; percent: Prisma.Decimal | string | number };
/** Target bulan (YYYY-MM); percent 0 = bulan ditandai tanpa target. */
export type ScheduleTarget = { month: string; percent: Prisma.Decimal | string | number };
export type ScheduleStatus = 'ON_TRACK' | 'LATE' | 'FINISHED';

/** Batas tertinggal dari rencana (poin persen) yang masih dianggap On Track. */
export const ON_TRACK_TOLERANCE = 5;

const DAY = 24 * 60 * 60 * 1000;
const D = (value: Prisma.Decimal | string | number) => new Prisma.Decimal(value);
const time = (date: string) => new Date(`${date}T00:00:00Z`).getTime();
const toDate = (value: number) => new Date(value).toISOString().slice(0, 10);

export const dateOnly = (value: Date) => value.toISOString().slice(0, 10);

const weekday = (date: string) => (new Date(time(date)).getUTCDay() + 6) % 7;
const firstOfMonth = (date: string) => `${date.slice(0, 7)}-01`;
const lastOfMonth = (date: string) => {
  const value = new Date(time(firstOfMonth(date)));
  return toDate(Date.UTC(value.getUTCFullYear(), value.getUTCMonth() + 1, 0));
};

/** Senin dari minggu yang memuat tanggal ini. */
export function mondayOf(date: string) {
  return toDate(time(date) - weekday(date) * DAY);
}

/** Awal minggu kalender per bulan yang memuat tanggal ini: Senin, tetapi tidak sebelum tanggal 1 bulannya. */
export function weekStartOf(date: string) {
  const monday = mondayOf(date);
  const first = firstOfMonth(date);
  return monday < first ? first : monday;
}

/** Minggu ke-berapa di bulannya; minggu ke-1 memuat tanggal 1. */
const weekIndex = (weekStart: string) => Math.floor((Number(weekStart.slice(8)) - 1 + weekday(firstOfMonth(weekStart))) / 7) + 1;

/**
 * Minggu kalender sepanjang proyek: Senin–Minggu, dipotong di pergantian bulan sehingga sebulan berisi 4–6 minggu.
 * Minggu pertama dan terakhir juga dipotong tanggal proyek.
 */
export function scheduleWeeks(projectStart: string, projectEnd: string): ScheduleWeek[] {
  const weeks: ScheduleWeek[] = [];
  for (let weekStart = weekStartOf(projectStart); weekStart <= projectEnd; ) {
    const sunday = toDate(time(weekStart) + (6 - weekday(weekStart)) * DAY);
    const weekEnd = [sunday, lastOfMonth(weekStart)].sort()[0]!;
    const start = weekStart < projectStart ? projectStart : weekStart;
    const end = weekEnd > projectEnd ? projectEnd : weekEnd;
    weeks.push({ weekStart, index: weekIndex(weekStart), start, end, month: weekStart.slice(0, 7) });
    weekStart = toDate(time(weekEnd) + DAY);
  }
  return weeks;
}

/**
 * Jadwal efektif satu pekerjaan: persentase mingguan, ditambah sisa target bulan yang belum dirinci mingguan.
 * Sisa itu disebar ke minggu-minggu bulannya sebanding jumlah hari, hanya untuk perhitungan rencana.
 */
export function effectivePlan(plan: SchedulePlan[], targets: ScheduleTarget[], weeks: ScheduleWeek[]): SchedulePlan[] {
  const byWeek = new Map(plan.map((week) => [week.weekStart, D(week.percent)]));
  for (const target of targets) {
    const inMonth = weeks.filter((week) => week.month === target.month);
    const rest = D(target.percent).sub(monthTotal(plan, weeks, target.month));
    if (rest.lte(0) || inMonth.length === 0) continue;
    const days = (week: ScheduleWeek) => (time(week.end) - time(week.start)) / DAY + 1;
    const totalDays = inMonth.reduce((sum, week) => sum + days(week), 0);
    for (const week of inMonth) byWeek.set(week.weekStart, (byWeek.get(week.weekStart) ?? D(0)).add(rest.mul(days(week)).div(totalDays)));
  }
  return [...byWeek].map(([weekStart, percent]) => ({ weekStart, percent }));
}

/** Jumlah persentase satu pekerjaan. */
export const planTotal = (plan: SchedulePlan[]) => plan.reduce((sum, week) => sum.add(D(week.percent)), D(0));

/** Jumlah mingguan di satu bulan. */
export const monthTotal = (plan: SchedulePlan[], weeks: ScheduleWeek[], month: string) => {
  const inMonth = new Set(weeks.filter((week) => week.month === month).map((week) => week.weekStart));
  return planTotal(plan.filter((week) => inMonth.has(week.weekStart)));
};

/** Total tepat satu pekerjaan: bulan bertarget dihitung targetnya, bulan lain jumlah mingguannya. */
export function scheduleTotal(plan: SchedulePlan[], targets: ScheduleTarget[], weeks: ScheduleWeek[]) {
  return targets.reduce((sum, target) => {
    const rest = D(target.percent).sub(monthTotal(plan, weeks, target.month));
    return rest.gt(0) ? sum.add(rest) : sum;
  }, planTotal(plan));
}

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
export function projectPlan(
  project: { startDate: Date; endDate: Date },
  leaves: ProgressLeaf[],
  weekPlans: Map<string, SchedulePlan[]>,
  targets: Map<string, ScheduleTarget[]> = new Map()
) {
  const weekList = scheduleWeeks(dateOnly(project.startDate), dateOnly(project.endDate));
  const plans = new Map(leaves.map((leaf) => [leaf.id, effectivePlan(weekPlans.get(leaf.id) ?? [], targets.get(leaf.id) ?? [], weekList)]));
  const measurable = leaves.filter((leaf) => D(leaf.volume).gt(0));
  const incomplete = measurable.filter((leaf) => !scheduleTotal(weekPlans.get(leaf.id) ?? [], targets.get(leaf.id) ?? [], weekList).eq(100)).length;
  const source: 'SCHEDULE' | 'IDEAL' = measurable.length > 0 && incomplete === 0 ? 'SCHEDULE' : 'IDEAL';
  const combined = source === 'SCHEDULE' ? combinePlans(measurable, plans) : [];
  const weeks = new Map(weekList.map((week) => [week.weekStart, week]));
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
