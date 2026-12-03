import type { Prisma } from '@prisma/client';
import { defaultLeadActivityTypes } from '../crm/LeadActivityTypeUseCase.js';
import { defaultProjectFacilities } from '../product/projectFacilities.js';
import { defaultFinancingBanks } from '../deal/defaultFinancingBanks.js';

/** Status kunjungan bawaan setiap company baru. */
export const DEFAULT_STATUSES = [
  { name: 'direncanakan', type: 'viewing', isDefaultStatus: true, isSystemStatus: true, priority: 1 },
  { name: 'belum dikerjakan', type: 'viewing', isSystemStatus: true, priority: 2 },
  { name: 'perlu reschedule', type: 'viewing', isSystemStatus: true, priority: 3 },
  { name: 'sudah visit', type: 'viewing', isClosingStatus: true, isSystemStatus: true, priority: 4 },
  { name: 'gagal', type: 'viewing', isFailedStatus: true, isSystemStatus: true, priority: 5 },
] as const;

/**
 * Data bawaan company baru: status, jenis aktivitas lead, fasilitas project, dan bank pembiayaan.
 * Dipakai pendaftaran mandiri dan pembuatan company oleh super admin, di dalam transaksi yang sama.
 */
export async function createTenantDefaults(tx: Prisma.TransactionClient, tenantId: string) {
  await tx.status.createMany({
    data: DEFAULT_STATUSES.map((status) => ({
      ...status,
      tenantId,
      defaultGuard: 'isDefaultStatus' in status && status.isDefaultStatus ? status.type : null,
      closingGuard: null,
    })),
  });
  await tx.leadActivityType.createMany({ data: defaultLeadActivityTypes(tenantId) });
  await tx.projectFacility.createMany({ data: defaultProjectFacilities(tenantId) });
  await tx.financingBank.createMany({ data: defaultFinancingBanks(tenantId) });
}
