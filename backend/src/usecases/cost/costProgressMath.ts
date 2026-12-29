import { Prisma } from '@prisma/client';

export type ProgressLeaf = { id: string; volume: string; total: string };

const D = (value: Prisma.Decimal | string | number) => new Prisma.Decimal(value);

/**
 * Progres proyek (0–100): rata-rata progres pekerjaan dibobot nilai RAB-nya, atau rata bila RAB masih 0.
 * Pekerjaan bervolume 0 tidak bisa dilaporkan sehingga tidak ikut dihitung.
 */
export function projectProgress(leaves: ProgressLeaf[], done: Map<string, Prisma.Decimal>) {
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

/** Rencana ideal (0–100) pada sebuah tanggal (YYYY-MM-DD) dari tanggal proyek. */
export function idealPlannedAt(start: Date, end: Date, date: string) {
  const span = end.getTime() - start.getTime();
  if (span <= 0) return date >= end.toISOString().slice(0, 10) ? 100 : 0;
  return idealCurve((new Date(`${date}T00:00:00Z`).getTime() - start.getTime()) / span);
}
