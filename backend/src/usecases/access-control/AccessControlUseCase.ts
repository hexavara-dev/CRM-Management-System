import type { PrismaClient } from '@prisma/client';

const USER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
} as const;

const PERMISSION_SELECT = {
  id: true,
  code: true,
  name: true,
  module: true,
  feature: true,
  description: true,
} as const;

/** Permission platform hanya berlaku untuk Super Admin, bukan Access Control tenant. */
const TENANT_PERMISSION_WHERE = { code: { notIn: ['companies.view', 'companies.manage'] } };

export class AccessControlUseCase {
  constructor(private prisma: PrismaClient) {}

  async listUsers(companyId: string) {
    return this.prisma.user.findMany({
      where: { tenantId: companyId, role: { not: 'super_admin' } },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }, { email: 'asc' }],
      select: USER_SELECT,
    });
  }

  async getUserAccess(companyId: string, userId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, tenantId: companyId, role: { not: 'super_admin' } },
      select: USER_SELECT,
    });
    if (!user) throw new Error('User not found');

    const [permissions, role, overrides] = await Promise.all([
      this.prisma.permission.findMany({ where: TENANT_PERMISSION_WHERE, orderBy: [{ module: 'asc' }, { feature: 'asc' }, { name: 'asc' }], select: PERMISSION_SELECT }),
      this.prisma.role.findUnique({ where: { code: user.role }, select: { id: true, code: true, name: true } }),
      this.prisma.userPermission.findMany({ where: { companyId, userId }, select: { permissionId: true, isAllowed: true } }),
    ]);

    const rolePermissionIds = role
      ? (await this.prisma.rolePermission.findMany({
          where: { companyId, roleId: role.id },
          select: { permissionId: true },
        })).map((item) => item.permissionId)
      : [];
    const overrideMap = new Map(overrides.map((item) => [item.permissionId, item.isAllowed]));
    const rolePermissionSet = new Set(rolePermissionIds);
    const effectivePermissionIds = permissions
      .filter((permission) => overrideMap.get(permission.id) ?? rolePermissionSet.has(permission.id))
      .map((permission) => permission.id);

    return {
      user,
      role,
      permissions,
      rolePermissionIds,
      overrides,
      effectivePermissionIds,
    };
  }

  async updateUserAccess(companyId: string, userId: string, permissionIds: string[]) {
    const current = await this.getUserAccess(companyId, userId);
    const requested = new Set(permissionIds);
    const knownPermissionIds = new Set(current.permissions.map((permission) => permission.id));
    const unknown = permissionIds.find((permissionId) => !knownPermissionIds.has(permissionId));
    if (unknown) throw new Error('Permission tidak valid');

    const baseline = new Set(current.rolePermissionIds);
    await this.prisma.$transaction(async (tx) => {
      for (const permission of current.permissions) {
        const desired = requested.has(permission.id);
        const baselineAllowed = baseline.has(permission.id);
        const key = { companyId_userId_permissionId: { companyId, userId, permissionId: permission.id } };

        if (desired === baselineAllowed) {
          await tx.userPermission.deleteMany({ where: { companyId, userId, permissionId: permission.id } });
        } else {
          await tx.userPermission.upsert({
            where: key,
            create: { companyId, userId, permissionId: permission.id, isAllowed: desired },
            update: { isAllowed: desired },
          });
        }
      }
    });

    return this.getUserAccess(companyId, userId);
  }

  /** Hapus semua override user sehingga aksesnya kembali mengikuti permission role. */
  async resetUserAccess(companyId: string, userId: string) {
    await this.getUserAccess(companyId, userId);
    await this.prisma.userPermission.deleteMany({ where: { companyId, userId } });
    return this.getUserAccess(companyId, userId);
  }
}
