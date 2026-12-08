import type { Prisma } from '@prisma/client';
import { defaultLeadActivityTypes } from '../crm/LeadActivityTypeUseCase.js';
import { defaultProjectFacilities } from '../product/projectFacilities.js';
import { defaultFinancingBanks } from '../deal/defaultFinancingBanks.js';

/** Status kunjungan bawaan setiap company baru. */
export const DEFAULT_STATUSES = [
  { name: 'Open', type: 'deal', isDefaultStatus: true, priority: 1, isSystemStatus: true },
  { name: 'Won', type: 'deal', isClosingStatus: true, priority: 2, isSystemStatus: true },
  { name: 'Lost', type: 'deal', isFailedStatus: true, priority: 3, isSystemStatus: true },
  { name: 'Terjadwal', type: 'viewing', isDefaultStatus: true, priority: 1 },
  { name: 'Reschedule', type: 'viewing', priority: 2 },
  { name: 'Selesai', type: 'viewing', isClosingStatus: true, priority: 3 },
  { name: 'Dibatalkan', type: 'viewing', isFailedStatus: true, priority: 4 },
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
      closingGuard: 'isClosingStatus' in status && status.isClosingStatus ? status.type : null,
    })),
  });
  await tx.leadActivityType.createMany({ data: defaultLeadActivityTypes(tenantId) });
  await tx.projectFacility.createMany({ data: defaultProjectFacilities(tenantId) });
  await tx.financingBank.createMany({ data: defaultFinancingBanks(tenantId) });
}
