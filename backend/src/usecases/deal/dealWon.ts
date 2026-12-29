import type { Prisma } from '@prisma/client';
import { dealUnitSelect, syncDealUnit } from './dealUnit.js';

type Tx = Prisma.TransactionClient;

/**
 * Fase awal Won: fase bertanda Won Deals bila ada, selain itu fase akhir pipeline Deal. Fase ini dan semua fase
 * sesudahnya berarti Deal sudah Won (unit SOLD, reservasi Selesai).
 */
export async function wonStartStage(tx: Tx, tenantId: string) {
  const won = await tx.stage.findFirst({
    where: { tenantId, entityType: 'deal', isWonStage: true, isActive: true },
    select: { position: true },
  });
  if (won) return won;
  return tx.stage.findFirst({
    where: { tenantId, entityType: 'deal', isTerminalStage: true, isActive: true },
    select: { position: true },
  });
}

/**
 * Fase awal Won (lihat wonStartStage) dan semua fase sesudahnya berarti Deal sudah Won. Dipanggil setelah konfigurasi pipeline
 * berubah (fase Won/akhir berubah atau urutan berubah): Deal yang sudah berada di fase tersebut tetapi belum
 * Won ikut ditandai Won, unitnya menjadi SOLD dan reservasinya Selesai. Deal Lost tidak disentuh.
 * Aman dipanggil berulang; mengembalikan jumlah Deal yang diubah.
 */
export async function markDealsWonFromStage(tx: Tx, tenantId: string, actorId?: string | null) {
  const wonStage = await wonStartStage(tx, tenantId);
  if (!wonStage) return 0;
  const deals = await tx.lead.findMany({
    where: {
      tenantId,
      isDeal: true,
      stage: { entityType: 'deal', position: { gte: wonStage.position } },
      OR: [{ statusId: null }, { status: { isClosingStatus: false, isFailedStatus: false } }],
    },
    select: {
      ...dealUnitSelect,
      closingDate: true,
      refCode: true,
      customer: { select: { firstName: true, lastName: true } },
      unit: { select: { code: true, status: true } },
    },
  });
  if (!deals.length) return 0;
  const wonStatus = await tx.status.findFirst({
    where: { tenantId, type: 'deal', isClosingStatus: true },
    select: { id: true },
  });
  if (!wonStatus) {
    throw new Error('Tahapan tidak dapat dihitung sebagai Won Deals karena status Deal Won belum dikonfigurasi. (conflict)');
  }
  const closingDate = new Date();
  for (const before of deals) {
    const after = await tx.lead.update({
      where: { id: before.id },
      data: { statusId: wonStatus.id, closingDate: before.closingDate ?? closingDate },
      select: dealUnitSelect,
    });
    try {
      // Deal ini belum Won, tetapi tanda Won fase mungkin sudah terpasang lebih dulu (fase baru dijadikan Won).
      // Keadaan sebelum harus "belum Won" agar unit RESERVED ikut menjadi SOLD, tidak hanya reservasinya.
      await syncDealUnit(tx, tenantId, { ...before, stage: { isWonStage: false } }, after, actorId);
    } catch (error) {
      // Deal di fase ini atau sesudahnya ikut menjadi Won; sebutkan Deal yang unitnya tidak sinkron.
      const customer = [before.customer?.firstName, before.customer?.lastName].filter(Boolean).join(' ');
      const deal = [customer, before.refCode].filter(Boolean).join(' / ') || 'sebuah Deal';
      const unit = before.unit ? `unit ${before.unit.code} berstatus ${before.unit.status}` : 'unitnya tidak ditemukan';
      throw new Error(
        `Tahapan tidak dapat dihitung sebagai Won Deals: Deal ${deal} di tahapan ini atau sesudahnya akan menjadi Won, tetapi ${unit}. Periksa unit Deal tersebut terlebih dahulu. (conflict)`,
        { cause: error },
      );
    }
  }
  return deals.length;
}

