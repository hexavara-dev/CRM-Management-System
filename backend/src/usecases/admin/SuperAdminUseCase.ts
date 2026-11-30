import bcrypt from 'bcryptjs';
import type { Prisma, PrismaClient } from '@prisma/client';
import { createTenantDefaults } from '../auth/tenantDefaults.js';

/** Role yang bisa diatur super admin di company: Admin Perusahaan (owner) dan Sales (member). */
export const COMPANY_ROLES = ['owner', 'member'] as const;
export type CompanyRole = (typeof COMPANY_ROLES)[number];
export const SUPER_ADMIN_ROLE = 'super_admin';

export type CompanyUserInput = { name: string; email: string; password: string; role: CompanyRole };
export type CompanyUserUpdate = { name?: string; role?: CompanyRole; password?: string };

const USER_SELECT = { id: true, name: true, email: true, role: true, createdAt: true } as const;
/** Company milik super admin (platform) tidak termasuk company yang dikelola. */
const MANAGED_COMPANY = { users: { none: { role: SUPER_ADMIN_ROLE } } } satisfies Prisma.CompanyWhereInput;

/**
 * Pengelolaan company dan user lintas tenant oleh super admin.
 * Hanya data akun; data CRM tiap company (lead, deal, project) tidak disentuh.
 */
export class SuperAdminUseCase {
  constructor(private prisma: PrismaClient) {}

  async listCompanies() {
    const companies = await this.prisma.company.findMany({
      where: MANAGED_COMPANY,
      orderBy: { createdAt: 'desc' },
      select: { id: true, name: true, plan: true, createdAt: true },
    });
    const counts = await this.prisma.user.groupBy({
      by: ['tenantId', 'role'],
      where: { tenantId: { in: companies.map((company) => company.id) } },
      _count: { _all: true },
    });
    const count = (tenantId: string, role: CompanyRole) =>
      counts.find((row) => row.tenantId === tenantId && row.role === role)?._count._all ?? 0;
    return companies.map((company) => ({
      ...company,
      adminCount: count(company.id, 'owner'),
      salesCount: count(company.id, 'member'),
    }));
  }

  async getCompany(companyId: string) {
    const company = await this.prisma.company.findFirst({
      where: { id: companyId, ...MANAGED_COMPANY },
      select: { id: true, name: true, plan: true, createdAt: true },
    });
    if (!company) throw new Error('Company not found');
    const users = await this.prisma.user.findMany({
      where: { tenantId: companyId },
      orderBy: [{ role: 'desc' }, { createdAt: 'asc' }],
      select: USER_SELECT,
    });
    return { ...company, users };
  }

  /** Company baru beserta Admin Perusahaan pertama dan data bawaannya. */
  async createCompany(name: string, admin: Omit<CompanyUserInput, 'role'>) {
    await this.assertEmailFree(admin.email);
    const password = await bcrypt.hash(admin.password, 10);
    return this.prisma.$transaction(async (tx) => {
      const company = await tx.company.create({ data: { name, plan: 'free' }, select: { id: true, name: true, plan: true, createdAt: true } });
      const user = await tx.user.create({
        data: { tenantId: company.id, name: admin.name, email: admin.email, password, role: 'owner' },
        select: USER_SELECT,
      });
      await createTenantDefaults(tx, company.id);
      return { ...company, users: [user] };
    });
  }

  async createUser(companyId: string, input: CompanyUserInput) {
    await this.getCompany(companyId);
    await this.assertEmailFree(input.email);
    return this.prisma.user.create({
      data: { tenantId: companyId, name: input.name, email: input.email, role: input.role, password: await bcrypt.hash(input.password, 10) },
      select: USER_SELECT,
    });
  }

  async updateUser(companyId: string, userId: string, input: CompanyUserUpdate) {
    const user = await this.companyUser(companyId, userId);
    if (input.role === 'member' && user.role === 'owner') await this.assertAnotherAdmin(companyId, userId);
    return this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.role !== undefined ? { role: input.role } : {}),
        ...(input.password !== undefined ? { password: await bcrypt.hash(input.password, 10) } : {}),
      },
      select: USER_SELECT,
    });
  }

  async deleteUser(companyId: string, userId: string) {
    const user = await this.companyUser(companyId, userId);
    if (user.role === 'owner') await this.assertAnotherAdmin(companyId, userId);
    await this.prisma.user.delete({ where: { id: userId } });
    return { message: 'User deleted' };
  }

  /** User di company yang dikelola; super admin tidak bisa diubah lewat jalur ini. */
  private async companyUser(companyId: string, userId: string) {
    await this.getCompany(companyId);
    const user = await this.prisma.user.findFirst({
      where: { id: userId, tenantId: companyId, role: { in: [...COMPANY_ROLES] } },
      select: { id: true, role: true },
    });
    if (!user) throw new Error('User not found');
    return user;
  }

  private async assertAnotherAdmin(companyId: string, userId: string) {
    const others = await this.prisma.user.count({ where: { tenantId: companyId, role: 'owner', id: { not: userId } } });
    if (!others) throw new Error('Conflict: a company must keep at least one company admin');
  }

  private async assertEmailFree(email: string) {
    if (await this.prisma.user.findFirst({ where: { email }, select: { id: true } })) {
      throw new Error('Email already registered');
    }
  }
}
