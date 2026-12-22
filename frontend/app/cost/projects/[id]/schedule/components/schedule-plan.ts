import type { CostScheduleItem, CostScheduleWeek } from "@/hooks/use-cost-schedule";

/** Jadwal satu pekerjaan: awal minggu → persentase volume. Minggu 0% tetap terhitung terjadwal. */
export type Plan = Record<string, number>;
export type Plans = Record<string, Plan>;
export type Period = "week" | "month";
export type View = "gantt" | "percent";

/** Satu kolom waktu; kolom bulan memuat beberapa minggu. */
/** `group` = judul baris atas (bulan pada tampilan mingguan, tahun pada tampilan bulanan); `range` = tanggal untuk tooltip. */
export type Column = { key: string; label: string; group: string; range: string; start: string; end: string; weeks: string[] };

export const EMPTY_PLAN: Plan = {};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const monthOf = (date: string) => MONTHS[Number(date.slice(5, 7)) - 1];
const dayOf = (date: string) => Number(date.slice(8, 10));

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
      columns.push({ key: week.month, label: monthOf(week.start), group: week.month.slice(0, 4), range: rangeLabel(week.start, week.end), start: week.start, end: week.end, weeks: [week.weekStart] });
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

/**
 * Klik kolom Gantt: menjadwalkan minggu yang belum terisi, atau membatalkan semuanya bila sudah penuh.
 * Pembagian yang masih rata dihitung ulang; persentase yang sudah diubah manual tidak ditimpa.
 */
export function togglePlan(plan: Plan, weeks: string[]): Plan {
  const planned = Object.keys(plan);
  const isEven = planned.length === 0 || samePlan(plan, evenPlan(planned));
  const next = { ...plan };
  if (weeks.every((week) => week in plan)) for (const week of weeks) delete next[week];
  else for (const week of weeks) next[week] ??= 0;
  const remaining = Object.keys(next);
  return isEven && remaining.length > 0 ? evenPlan(remaining) : next;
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
