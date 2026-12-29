import { Prisma, type PrismaClient } from '@prisma/client';

type Db = Prisma.TransactionClient | PrismaClient;
const D = (value: Prisma.Decimal | string | number) => new Prisma.Decimal(value);

/**
 * Nilai kontrak proyek: nilai adendum terbaru (tanggal, lalu urutan), atau anggaran bila belum ada adendum.
 * Termin lama berkategori ADENDUM yang masih tersisa (sudah menerima pemasukan) tetap ditambahkan agar nilainya tidak hilang.
 */
export async function contractValueOf(db: Db, projectId: string, budget: Prisma.Decimal | string | number) {
  const [latest, legacy] = await Promise.all([
    db.costAddendum.findFirst({
      where: { projectId },
      orderBy: [{ date: 'desc' }, { sequence: 'desc' }],
      select: { contractValue: true },
    }),
    db.costTermin.aggregate({ where: { projectId, category: 'ADENDUM' }, _sum: { nominal: true } }),
  ]);
  return D(latest?.contractValue ?? budget).add(D(legacy._sum.nominal ?? 0));
}
