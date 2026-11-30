import bcrypt from 'bcryptjs';
import type { Prisma, PrismaClient } from '@prisma/client';
import { createTenantDefaults } from '../auth/tenantDefaults.js';

/** Role yang bisa diatur super admin di company: Admin Perusahaan (owner) dan Sales (member). */
export const COMPANY_ROLES = ['owner', 'member'] as const;
export type CompanyRole = (typeof COMPANY_ROLES)[number];
export const SUPER_ADMIN_ROLE = 'super_admin';

export type CompanyUserInput = { name: string; email: string; password: string; role: CompanyRole; isActive?: boolean };
export type CompanyUserUpdate = { name?: string; role?: CompanyRole; password?: string; isActive?: boolean };

export type UserListFilter = {
  page: number;
  limit: number;
  search?: string | undefined;
  companyId?: string | undefined;
  role?: CompanyRole | undefined;
  status?: 'active' | 'inactive' | undefined;
};

const USER_SELECT ={ id: true, name: true, email: true, role: true, isActive: true, createdAt: true } as const;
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

  /** Semua user Admin Perusahaan dan Sales lintas company (tanpa super admin). */
  async listUsers(filter: UserListFilter) {
    const search = filter.search?.trim();
    const where: Prisma.UserWhereInput = {
      role: filter.role ?? { in: [...COMPANY_ROLES] },
      tenant: { ...MANAGED_COMPANY, ...(filter.companyId ? { id: filter.companyId } : {}) },
      ...(filter.status ? { isActive: filter.status === 'active' } : {}),
      ...(search ? { OR: [{ name: { contains: search } }, { email: { contains: search } }] } : {}),
    };
    const [total, users] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
        select: { ...USER_SELECT, tenant: { select: { id: true, name: true } } },
      }),
    ]);
    return {
      data: users.map(({ tenant, ...user }) => ({ ...user, company: tenant })),
      meta: { page: filter.page, limit: filter.limit, total, totalPages: Math.max(1, Math.ceil(total / filter.limit)) },
    };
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
      data: {
        tenantId: companyId,
        name: input.name,
        email: input.email,
        role: input.role,
        isActive: input.isActive ?? true,
        password: await bcrypt.hash(input.password, 10),
      },
      select: USER_SELECT,
    });
  }

  async updateUser(companyId: string, userId: string, input: CompanyUserUpdate) {
    const user = await this.companyUser(companyId, userId);
    // Admin aktif yang diturunkan jadi Sales atau dinonaktifkan tidak boleh menjadi yang terakhir.
    const losesAdmin = user.role === 'owner' && user.isActive && (input.role === 'member' || input.isActive === false);
    if (losesAdmin) await this.assertAnotherAdmin(companyId, userId);
    return this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.role !== undefined ? { role: input.role } : {}),
        ...(input.password !== undefined ? { password: await bcrypt.hash(input.password, 10) } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      select: USER_SELECT,
    });
  }

  async deleteUser(companyId: string, userId: string) {
    const user = await this.companyUser(companyId, userId);
    if (user.role === 'owner' && user.isActive) await this.assertAnotherAdmin(companyId, userId);
    await this.prisma.user.delete({ where: { id: userId } });
    return { message: 'User deleted' };
  }

  /** User di company yang dikelola; super admin tidak bisa diubah lewat jalur ini. */
  private async companyUser(companyId: string, userId: string) {
    await this.getCompany(companyId);
    const user = await this.prisma.user.findFirst({
      where: { id: userId, tenantId: companyId, role: { in: [...COMPANY_ROLES] } },
      select: { id: true, role: true, isActive: true },
    });
    if (!user) throw new Error('User not found');
    return user;
  }

  private async assertAnotherAdmin(companyId: string, userId: string) {
    const others = await this.prisma.user.count({ where: { tenantId: companyId, role: 'owner', isActive: true, id: { not: userId } } });
    if (!others) throw new Error('Conflict: a company must keep at least one active company admin');
  }

  private async assertEmailFree(email: string) {
    if (await this.prisma.user.findFirst({ where: { email }, select: { id: true } })) {
      throw new Error('Email already registered');
    }
  }
}
