import type { Prisma } from '@prisma/client';
import { dealUnitSelect, syncDealUnit } from './dealUnit.js';

type Tx = Prisma.TransactionClient;

/**
 * Fase Won dan semua fase sesudahnya berarti Deal sudah Won. Dipanggil setelah konfigurasi pipeline
 * berubah (fase ditandai Won atau urutan berubah): Deal yang sudah berada di fase tersebut tetapi belum
 * Won ikut ditandai Won, unitnya menjadi SOLD dan reservasinya Selesai. Deal Lost tidak disentuh.
 * Aman dipanggil berulang; mengembalikan jumlah Deal yang diubah.
 */
export async function markDealsWonFromStage(tx: Tx, tenantId: string, actorId?: string | null) {
  const wonStage = await tx.stage.findFirst({
    where: { tenantId, entityType: 'deal', isWonStage: true, isActive: true },
    select: { position: true },
  });
  if (!wonStage) return 0;
  const deals = await tx.lead.findMany({
    where: {
      tenantId,
      isDeal: true,
      stage: { entityType: 'deal', position: { gte: wonStage.position } },
      OR: [{ statusId: null }, { status: { isClosingStatus: false, isFailedStatus: false } }],
    },
    select: { ...dealUnitSelect, closingDate: true },
  });
  if (!deals.length) return 0;
  const wonStatus = await tx.status.findFirst({
    where: { tenantId, type: 'deal', isClosingStatus: true },
    select: { id: true },
  });
  if (!wonStatus) throw new Error('No Won Deal status configured');
  const closingDate = new Date();
  for (const before of deals) {
    const after = await tx.lead.update({
      where: { id: before.id },
      data: { statusId: wonStatus.id, closingDate: before.closingDate ?? closingDate },
      select: dealUnitSelect,
    });
    await syncDealUnit(tx, tenantId, before, after, actorId);
  }
  return deals.length;
}
