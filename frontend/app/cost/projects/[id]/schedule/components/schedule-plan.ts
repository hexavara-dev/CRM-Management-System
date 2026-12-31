import type { CostScheduleItem, CostScheduleWeek } from "@/hooks/use-cost-schedule";

/** Jadwal satu pekerjaan: awal minggu → persentase volume. Minggu 0% tetap terhitung terjadwal. */
export type Plan = Record<string, number>;
export type Plans = Record<string, Plan>;
/** Target per bulan (YYYY-MM → persentase) per pekerjaan; 0 = bulan ditandai tanpa target. */
export type Targets = Record<string, Plan>;
export type Period = "week" | "month";
export type View = "gantt" | "percent";
/** Satuan isian di tampilan Presentase: persen, atau volume pekerjaan (disimpan tetap sebagai persen). */
export type Unit = "percent" | "volume";

/** Satu kolom waktu; kolom bulan memuat beberapa minggu. */
/** `group` = judul baris atas (bulan pada tampilan mingguan, tahun pada tampilan bulanan); `range` = tanggal untuk tooltip. */
export type Column = { key: string; label: string; group: string; range: string; start: string; end: string; weeks: string[]; month: string };

export const EMPTY_PLAN: Plan = {};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const monthOf = (date: string) => MONTHS[Number(date.slice(5, 7)) - 1];
const dayOf = (date: string) => Number(date.slice(8, 10));

/** "2027-01" → "Jan 2027". */
export const monthName = (month: string) => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
export const formatDate = (date: string) => `${dayOf(date)} ${monthOf(date)} ${date.slice(0, 4)}`;

export const formatPercent = (value: number | string) => `${Number(value).toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`;

/** Jumlah persentase pada minggu tertentu (default semua minggu), dibulatkan 2 desimal. */
export const sumPlan = (plan: Plan, weeks: string[] = Object.keys(plan)) => Math.round(weeks.reduce((sum, week) => sum + (plan[week] ?? 0), 0) * 100) / 100;

function rangeLabel(start: string, end: string) {
  if (start === end) return `${dayOf(start)} ${monthOf(start)}`;
  if (start.slice(0, 7) === end.slice(0, 7)) return `${dayOf(start)}–${dayOf(end)} ${monthOf(end)}`;
  return `${dayOf(start)} ${monthOf(start)} – ${dayOf(end)} ${monthOf(end)}`;
}

export function buildColumns(weeks: CostScheduleWeek[], period: Period): Column[] {
  if (period === "week") {
    return weeks.map((week) => ({
      key: week.weekStart,
      label: `Minggu ${week.index}`,
      group: `${monthOf(week.start)} ${week.start.slice(0, 4)}`,
      range: rangeLabel(week.start, week.end),
      start: week.start,
      end: week.end,
      weeks: [week.weekStart],
      month: week.month,
    }));
  }
  const columns: Column[] = [];
  for (const week of weeks) {
    const last = columns.at(-1);
    if (last?.key === week.month) {
      last.weeks.push(week.weekStart);
      last.end = week.end;
      last.range = rangeLabel(last.start, week.end);
    } else {
      columns.push({ key: week.month, label: monthOf(week.start), group: week.month.slice(0, 4), range: rangeLabel(week.start, week.end), start: week.start, end: week.end, weeks: [week.weekStart], month: week.month });
    }
  }
  return columns;
}

/** Persentase (default 100%) dibagi rata (2 desimal); sisa pembulatan masuk ke minggu terakhir. */
export function evenPlan(weeks: string[], percent = 100): Plan {
  const sorted = [...weeks].sort();
  const cents = Math.round(percent * 100);
  const base = Math.floor(cents / sorted.length);
  return Object.fromEntries(sorted.map((week, index) => [week, (index === sorted.length - 1 ? cents - base * (sorted.length - 1) : base) / 100]));
}

export const samePlan = (a: Plan, b: Plan) => {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((week) => a[week] === b[week]);
};

/** Klik minggu di Gantt: hanya menandai minggu dikerjakan (0%), atau membatalkan tanda bila semuanya sudah ditandai. */
export function togglePlan(plan: Plan, weeks: string[]): Plan {
  const next = { ...plan };
  if (weeks.every((week) => week in plan)) for (const week of weeks) delete next[week];
  else for (const week of weeks) next[week] ??= 0;
  return next;
}

const round = (value: number) => Math.round(value * 100) / 100;

/** Minggu-minggu setiap bulan (YYYY-MM). */
export function weeksByMonth(weeks: CostScheduleWeek[]) {
  const byMonth = new Map<string, string[]>();
  for (const week of weeks) byMonth.set(week.month, [...(byMonth.get(week.month) ?? []), week.weekStart]);
  return byMonth;
}

/** Nilai satu bulan: targetnya bila ada (> 0), selain itu jumlah mingguan; null bila bulan itu tidak dijadwalkan sama sekali. */
export function monthValue(plan: Plan, target: Plan, month: string, monthWeeks: string[]) {
  const goal = target[month];
  if (goal !== undefined && goal > 0) return goal;
  if (goal === undefined && !monthWeeks.some((week) => week in plan)) return null;
  return sumPlan(plan, monthWeeks);
}

/** Total pekerjaan: bulan bertarget dihitung targetnya, bulan lain jumlah mingguannya (sama dengan backend). */
export function itemTotal(plan: Plan, target: Plan, byMonth: Map<string, string[]>) {
  let total = sumPlan(plan);
  for (const [month, goal] of Object.entries(target)) total += Math.max(goal - sumPlan(plan, byMonth.get(month) ?? []), 0);
  return round(total);
}

/** Bulan bertarget yang rincian mingguannya belum mencapai target. */
export function shortMonths(plan: Plan, target: Plan, byMonth: Map<string, string[]>) {
  return Object.entries(target)
    .map(([month, goal]) => ({ month, missing: round(goal - sumPlan(plan, byMonth.get(month) ?? [])) }))
    .filter((entry) => entry.missing > 0)
    .sort((x, y) => x.month.localeCompare(y.month));
}

export type ItemPlan = { plan: Plan; target: Plan };

/** Klik bulan di Gantt: menandai bulan dikerjakan (target kosong), atau menghapus target dan minggu-minggunya bila sudah ditandai. */
export function toggleMonth({ plan, target }: ItemPlan, month: string, monthWeeks: string[]): ItemPlan {
  if (month in target || monthWeeks.some((week) => week in plan)) {
    const nextPlan = { ...plan };
    for (const week of monthWeeks) delete nextPlan[week];
    const { [month]: _removed, ...nextTarget } = target;
    return { plan: nextPlan, target: nextTarget };
  }
  return { plan, target: { ...target, [month]: 0 } };
}

/**
 * Isi target bulan; minggu-minggunya otomatis ikut dibagi (rata bila masih kosong, proporsional bila sudah diisi)
 * dan masih bisa diubah manual. 0 menghapus targetnya (minggu-minggu yang sudah diisi tetap).
 */
export function setTarget({ plan, target }: ItemPlan, month: string, percent: number, monthWeeks: string[]): ItemPlan {
  if (percent > 0) return { plan: fillPlan(plan, monthWeeks, percent), target: { ...target, [month]: percent } };
  const { [month]: _removed, ...rest } = target;
  return { plan, target: rest };
}

/** 100% dibagi rata ke bulan-bulan, lalu target tiap bulan dibagi rata ke minggunya. */
function evenMonths(months: string[], byMonth: Map<string, string[]>): ItemPlan {
  if (months.length === 0) return { plan: {}, target: {} };
  const target = evenPlan(months);
  const plan: Plan = {};
  for (const month of months) Object.assign(plan, evenPlan(byMonth.get(month) ?? [], target[month]));
  return { plan, target };
}

/** Klik bulan di Gantt: tandai/batalkan bulan, lalu 100% otomatis dibagi rata ke semua bulan yang ditandai (bisa diubah manual). */
export function markMonth(item: ItemPlan, month: string, monthWeeks: string[], byMonth: Map<string, string[]>): ItemPlan {
  const next = toggleMonth(item, month, monthWeeks);
  const marked = [...byMonth.keys()].filter((key) => key in next.target || (byMonth.get(key) ?? []).some((week) => week in next.plan));
  return evenMonths(marked, byMonth);
}

/** Klik minggu di Gantt: tandai/batalkan minggu, lalu 100% otomatis dibagi rata ke semua minggu yang ditandai (bisa diubah manual). */
export function markWeeks(item: ItemPlan, weeks: string[]): ItemPlan {
  const marked = Object.keys(togglePlan(item.plan, weeks));
  return { plan: marked.length > 0 ? evenPlan(marked) : {}, target: {} };
}

/**
 * Tombol "Bagi rata". Bulanan: 100% dibagi rata ke bulan yang ditandai (atau semua bulan), rincian mingguannya dikosongkan.
 * Mingguan: target tiap bulan dibagi rata ke minggu bulannya; sisa 100% di luar bulan bertarget dibagi ke minggu yang ditandai.
 */
export function evenItem({ plan, target }: ItemPlan, period: Period, byMonth: Map<string, string[]>): ItemPlan {
  const months = [...byMonth.keys()];
  if (period === "month") {
    const marked = months.filter((month) => month in target || (byMonth.get(month) ?? []).some((week) => week in plan));
    return { plan: {}, target: evenPlan(marked.length > 0 ? marked : months) };
  }
  const next: Plan = {};
  const goals = Object.entries(target).filter(([, goal]) => goal > 0);
  for (const [month, goal] of goals) {
    const monthWeeks = byMonth.get(month) ?? [];
    const marked = monthWeeks.filter((week) => week in plan);
    Object.assign(next, evenPlan(marked.length > 0 ? marked : monthWeeks, goal));
  }
  const targeted = new Set(goals.flatMap(([month]) => byMonth.get(month) ?? []));
  const rest = round(100 - goals.reduce((sum, [, goal]) => sum + goal, 0));
  const free = Object.keys(plan).filter((week) => !targeted.has(week));
  const open = free.length > 0 ? free : goals.length === 0 ? months.flatMap((month) => byMonth.get(month) ?? []) : [];
  if (rest > 0 && open.length > 0) Object.assign(next, evenPlan(open, rest));
  // Bulan yang hanya ditandai tetap ditandai.
  const keep = Object.fromEntries(Object.entries(target).filter(([, goal]) => goal === 0));
  return { plan: next, target: { ...keep, ...Object.fromEntries(goals) } };
}

/**
 * Isi kolom Presentase. 0 = tidak terjadwal. Angka bulan dibagi ke minggunya sesuai perbandingan yang sudah ada,
 * atau rata bila masih kosong; jumlahnya selalu tepat sama dengan angka yang diisi.
 */
export function fillPlan(plan: Plan, weeks: string[], percent: number): Plan {
  const next = { ...plan };
  for (const week of weeks) delete next[week];
  if (percent <= 0) return next;
  const planned = weeks.filter((week) => week in plan);
  const current = sumPlan(plan, planned);
  if (current === 0) {
    const spread = evenPlan(planned.length > 0 ? planned : weeks, percent);
    for (const [week, value] of Object.entries(spread)) if (value > 0 || week in plan) next[week] = value;
    return next;
  }
  // Pembulatan kumulatif: selisih tiap minggu paling banyak 0,01 dan totalnya tidak bergeser.
  let sum = 0;
  let given = 0;
  for (const week of planned) {
    sum += plan[week];
    const reached = Math.round((percent * 100 * sum) / current);
    next[week] = (reached - given) / 100;
    given = reached;
  }
  return next;
}

export const plansOf = (items: CostScheduleItem[]): Plans =>
  Object.fromEntries(items.filter((item) => item.isLeaf).map((item) => [item.id, Object.fromEntries(item.weeks.map((week) => [week.weekStart, week.percent]))]));

export const targetsOf = (items: CostScheduleItem[]): Targets =>
  Object.fromEntries(items.filter((item) => item.isLeaf).map((item) => [item.id, Object.fromEntries((item.months ?? []).map((target) => [target.month, target.percent]))]));

/** Nilai bulanan gabungan sub-pekerjaan setiap induk (target atau jumlah mingguan), dibobot nilai anggaran. */
export function parentMonths(items: CostScheduleItem[], plans: Plans, targets: Targets, byMonth: Map<string, string[]>): Plans {
  const monthly: Plans = {};
  for (const item of items) {
    if (!item.isLeaf) continue;
    const values: Plan = {};
    for (const [month, monthWeeks] of byMonth) {
      const value = monthValue(plans[item.id] ?? EMPTY_PLAN, targets[item.id] ?? EMPTY_PLAN, month, monthWeeks);
      if (value !== null) values[month] = value;
    }
    monthly[item.id] = values;
  }
  return parentPlans(items, monthly);
}

/** Jadwal gabungan sub-pekerjaan untuk setiap pekerjaan induk, dibobot nilai anggaran (rata bila semuanya masih 0). */
export function parentPlans(items: CostScheduleItem[], plans: Plans): Plans {
  const parentOf = new Map(items.map((item) => [item.id, item.parentId]));
  const leavesOf = new Map<string, CostScheduleItem[]>();
  for (const item of items) {
    if (!item.isLeaf) continue;
    for (let parent = item.parentId; parent; parent = parentOf.get(parent) ?? null) {
      const leaves = leavesOf.get(parent);
      if (leaves) leaves.push(item);
      else leavesOf.set(parent, [item]);
    }
  }
  const result: Plans = {};
  for (const [parent, leaves] of leavesOf) {
    const value = leaves.reduce((sum, leaf) => sum + Number(leaf.total), 0);
    const combined: Plan = {};
    for (const leaf of leaves) {
      const weight = value > 0 ? Number(leaf.total) / value : 1 / leaves.length;
      for (const [week, percent] of Object.entries(plans[leaf.id] ?? EMPTY_PLAN)) combined[week] = (combined[week] ?? 0) + percent * weight;
    }
    result[parent] = combined;
  }
  return result;
}

/** Lama proyek, mis. "2 Tahun", "9 Bulan", atau "1 Bulan 12 Hari" (dua satuan terbesar). */
export function formatDuration(start: string, end: string) {
  const from = new Date(`${start}T00:00:00Z`);
  const diff = (to: Date) => {
    let months = (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + to.getUTCMonth() - from.getUTCMonth();
    if (to.getUTCDate() < from.getUTCDate()) months--;
    const anchor = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + months, 1));
    const lastDay = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 0)).getUTCDate();
    anchor.setUTCDate(Math.min(from.getUTCDate(), lastDay));
    return { months, days: Math.round((to.getTime() - anchor.getTime()) / 86_400_000) };
  };
  const last = new Date(`${end}T00:00:00Z`);
  // Tanggal selesai ikut dikerjakan (1 Jan – 31 Mar = 3 bulan), kecuali 12 Jan – 12 Jan yang sudah genap.
  const exact = diff(last);
  const { months, days } = exact.months > 0 && exact.days === 0 ? exact : diff(new Date(last.getTime() + 86_400_000));
  const parts: [number, string][] = [
    [Math.floor(months / 12), "Tahun"],
    [months % 12, "Bulan"],
    [days, "Hari"],
  ];
  return parts
    .filter(([value]) => value > 0)
    .slice(0, 2)
    .map((part) => part.join(" "))
    .join(" ");
}
