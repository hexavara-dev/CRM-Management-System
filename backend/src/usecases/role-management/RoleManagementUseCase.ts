import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';

const SYSTEM_ROLE_CODES = ['super_admin', 'owner', 'member', 'project_manager', 'mandor'] as const;

const PERMISSION_SELECT = {
  id: true,
  code: true,
  name: true,
  module: true,
  feature: true,
  description: true,
} as const;

export type RoleInput = {
  name: string;
  description?: string | null;
  permissionIds: string[];
};

export class RoleManagementUseCase {
  constructor(private prisma: PrismaClient) {}

  async listPermissions() {
    return this.prisma.permission.findMany({
      orderBy: [{ module: 'asc' }, { feature: 'asc' }, { name: 'asc' }],
      select: PERMISSION_SELECT,
    });
  }

  async listRoles(companyId: string) {
    const roles = await this.prisma.role.findMany({
      where: {
        OR: [
          { code: { in: [...SYSTEM_ROLE_CODES] } },
          { permissions: { some: { companyId } } },
        ],
      },
      orderBy: [{ code: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        code: true,
        name: true,
        description: true,
        permissions: { where: { companyId }, select: { permissionId: true } },
      },
    });
    return roles.map(({ permissions, ...role }) => ({ ...role, permissionIds: permissions.map((item) => item.permissionId), isSystem: SYSTEM_ROLE_CODES.includes(role.code as (typeof SYSTEM_ROLE_CODES)[number]) }));
  }

  async createRole(companyId: string, input: RoleInput) {
    await this.assertUniqueName(companyId, input.name);
    const permissionIds = await this.validatePermissions(input.permissionIds);
    if (!permissionIds.length) throw new Error('Role harus memiliki minimal satu permission');
    const code = `${input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 35) || 'role'}-${randomUUID().slice(0, 8)}`;
    const role = await this.prisma.$transaction(async (tx) => {
      const created = await tx.role.create({ data: { code, name: input.name.trim(), description: input.description?.trim() || null } });
      await tx.rolePermission.createMany({ data: permissionIds.map((permissionId) => ({ companyId, roleId: created.id, permissionId })), skipDuplicates: true });
      return created;
    });
    return this.getRole(companyId, role.id);
  }

  async updateRole(companyId: string, roleId: string, input: RoleInput) {
    const role = await this.requireRole(companyId, roleId);
    await this.assertUniqueName(companyId, input.name, roleId);
    const permissionIds = await this.validatePermissions(input.permissionIds);
    if (!permissionIds.length) throw new Error('Role harus memiliki minimal satu permission');
    await this.prisma.$transaction(async (tx) => {
      if (!SYSTEM_ROLE_CODES.includes(role.code as (typeof SYSTEM_ROLE_CODES)[number])) {
        await tx.role.update({ where: { id: roleId }, data: { name: input.name.trim(), description: input.description?.trim() || null } });
      }
      await tx.rolePermission.deleteMany({ where: { companyId, roleId } });
      await tx.rolePermission.createMany({ data: permissionIds.map((permissionId) => ({ companyId, roleId, permissionId })), skipDuplicates: true });
    });
    return this.getRole(companyId, roleId);
  }

  async deleteRole(companyId: string, roleId: string) {
    const role = await this.requireRole(companyId, roleId);
    if (SYSTEM_ROLE_CODES.includes(role.code as (typeof SYSTEM_ROLE_CODES)[number])) throw new Error('System role tidak dapat dihapus');
    const assignedUsers = await this.prisma.user.count({ where: { tenantId: companyId, role: role.code } });
    if (assignedUsers) throw new Error('Role masih digunakan oleh user dan tidak dapat dihapus');
    await this.prisma.role.delete({ where: { id: roleId } });
    return { message: 'Role deleted' };
  }

  private async getRole(companyId: string, roleId: string) {
    const role = await this.requireRole(companyId, roleId);
    const permissions = await this.prisma.rolePermission.findMany({ where: { companyId, roleId }, select: { permission: { select: PERMISSION_SELECT } } });
    return { ...role, isSystem: SYSTEM_ROLE_CODES.includes(role.code as (typeof SYSTEM_ROLE_CODES)[number]), permissionIds: permissions.map((item) => item.permission.id), permissions: permissions.map((item) => item.permission) };
  }

  private async requireRole(companyId: string, roleId: string) {
    const role = await this.prisma.role.findUnique({ where: { id: roleId }, select: { id: true, code: true, name: true, description: true } });
    if (!role) throw new Error('Role not found');
    const isSystem = SYSTEM_ROLE_CODES.includes(role.code as (typeof SYSTEM_ROLE_CODES)[number]);
    if (!isSystem) {
      const scoped = await this.prisma.rolePermission.findFirst({ where: { companyId, roleId }, select: { roleId: true } });
      if (!scoped) throw new Error('Role tidak ditemukan di company ini');
    }
    return role;
  }

  private async validatePermissions(permissionIds: string[]) {
    const unique = [...new Set(permissionIds)];
    const count = await this.prisma.permission.count({ where: { id: { in: unique } } });
    if (count !== unique.length) throw new Error('Permission tidak valid');
    return unique;
  }

  private async assertUniqueName(companyId: string, name: string, excludedRoleId?: string) {
    const roles = await this.prisma.role.findMany({
      where: {
        ...(excludedRoleId ? { id: { not: excludedRoleId } } : {}),
        OR: [
          { code: { in: [...SYSTEM_ROLE_CODES] } },
          { permissions: { some: { companyId } } },
        ],
      },
      select: { name: true },
    });
    const normalized = name.trim().toLocaleLowerCase();
    if (roles.some((role) => role.name.trim().toLocaleLowerCase() === normalized)) {
      throw new Error('Nama role sudah digunakan di company ini');
    }
  }
}
