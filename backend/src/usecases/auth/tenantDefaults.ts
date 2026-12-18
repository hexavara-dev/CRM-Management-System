import type { Prisma } from '@prisma/client';
import { defaultLeadActivityTypes } from '../crm/LeadActivityTypeUseCase.js';
import { defaultLeadArchiveCategories } from '../crm/LeadArchiveCategoryUseCase.js';
import { defaultProjectFacilities } from '../product/projectFacilities.js';
import { defaultFinancingBanks } from '../deal/defaultFinancingBanks.js';
import { ALL_PERMISSIONS, DEFAULT_ROLE_PERMISSIONS } from './defaultRolePermissions.js';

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
 * Data bawaan company baru: status, jenis aktivitas lead, fasilitas project, bank pembiayaan, dan permission per role.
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
  await tx.leadArchiveCategory.createMany({ data: defaultLeadArchiveCategories(tenantId) });
  await tx.projectFacility.createMany({ data: defaultProjectFacilities(tenantId) });
  await tx.financingBank.createMany({ data: defaultFinancingBanks(tenantId) });
  await createDefaultRolePermissions(tx, tenantId);
}

/**
 * Permission bawaan setiap role untuk company baru, sama dengan yang diberikan migrasi RBAC ke company lama.
 * Role atau permission yang belum ada di database dilewati.
 */
export async function createDefaultRolePermissions(tx: Prisma.TransactionClient, tenantId: string) {
  const [roles, permissions] = await Promise.all([
    tx.role.findMany({ where: { code: { in: Object.keys(DEFAULT_ROLE_PERMISSIONS) } }, select: { id: true, code: true } }),
    tx.permission.findMany({ select: { id: true, code: true } }),
  ]);
  const data = roles.flatMap((role) => {
    const granted = DEFAULT_ROLE_PERMISSIONS[role.code];
    const allowed = granted === ALL_PERMISSIONS ? permissions : permissions.filter((permission) => granted?.includes(permission.code));
    return allowed.map((permission) => ({ companyId: tenantId, roleId: role.id, permissionId: permission.id }));
  });
  if (data.length) await tx.rolePermission.createMany({ data, skipDuplicates: true });
}
