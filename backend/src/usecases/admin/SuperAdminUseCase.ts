import { randomUUID } from 'crypto';
import bcrypt from 'bcryptjs';
import type { Prisma, PrismaClient } from '@prisma/client';
import { localStorage } from '../../infrastructure/storage/localStorage.js';
import { createTenantDefaults } from '../auth/tenantDefaults.js';
import { cloneTenantTemplate } from './tenantTemplate.js';
import { validateProductImage } from '../product/ProductMediaUseCase.js';

/** Role yang bisa diatur super admin di company: Admin Perusahaan (owner) dan Sales (member). */
// project_manager dan mandor: role Cost Management (penggabungan CBS).
export const COMPANY_ROLES = ['owner', 'member', 'project_manager', 'mandor'] as const;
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

/** Identitas dan informasi dasar company. */
export type CompanyProfileInput = {
  email?: string | null;
  phone?: string | null;
  address?: string | null;
};
export type CompanyUpdate = CompanyProfileInput & { name?: string; isActive?: boolean };

const COMPANY_SELECT = {
  id: true, name: true, plan: true, email: true, phone: true, address: true, logoUrl: true, isActive: true, createdAt: true,
  businessCategory: { select: { id: true, name: true } },
} as const;
const USER_SELECT = { id: true, name: true, email: true, role: true, isActive: true, createdAt: true } as const;
/**
 * Company yang dikelola: bukan company milik super admin (platform) dan bukan company template
 * kategori bisnis (template diatur lewat menu Kategori Bisnis).
 */
export const MANAGED_COMPANY = { isTemplate: false, users: { none: { role: SUPER_ADMIN_ROLE } } } satisfies Prisma.CompanyWhereInput;

/**
 * Pengelolaan company dan user lintas tenant oleh super admin.
 * Hanya data akun; data CRM tiap company (lead, deal, project) tidak disentuh.
 */
export class SuperAdminUseCase {
  constructor(
    private prisma: PrismaClient,
    private storage: typeof localStorage = localStorage
  ) {}

  async listCompanies() {
    const companies = await this.prisma.company.findMany({
      where: MANAGED_COMPANY,
      orderBy: { createdAt: 'desc' },
      select: COMPANY_SELECT,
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
      select: COMPANY_SELECT,
    });
    if (!company) throw new Error('Company not found');
    const users = await this.prisma.user.findMany({
      where: { tenantId: companyId },
      orderBy: [{ role: 'desc' }, { createdAt: 'asc' }],
      select: USER_SELECT,
    });
    return { ...company, users };
  }

  /**
   * Company baru beserta Admin Perusahaan pertama. Dengan kategori bisnis, seluruh konfigurasi disalin dari
   * company template kategori itu; tanpa kategori, memakai data bawaan seperti biasa.
   */
  async createCompany(name: string, admin: Omit<CompanyUserInput, 'role'>, profile: CompanyProfileInput = {}, businessCategoryId?: string | null) {
    await this.assertEmailFree(admin.email);
    const password = await bcrypt.hash(admin.password, 10);
    return this.prisma.$transaction(async (tx) => {
      const category = businessCategoryId
        ? await tx.businessCategory.findUnique({ where: { id: businessCategoryId }, select: { id: true, templateCompanyId: true } })
        : null;
      if (businessCategoryId && !category) throw new Error('Kategori bisnis tidak ditemukan (not found).');
      const company = await tx.company.create({
        data: { name, plan: 'free', ...profile, ...(category ? { businessCategoryId: category.id } : {}) },
        select: COMPANY_SELECT,
      });
      const user = await tx.user.create({
        data: { tenantId: company.id, name: admin.name, email: admin.email, password, role: 'owner' },
        select: USER_SELECT,
      });
      if (category) await cloneTenantTemplate(tx, category.templateCompanyId, company.id);
      else await createTenantDefaults(tx, company.id);
      return { ...company, users: [user] };
    }, { timeout: 30_000 });
  }

  /** Nama, informasi dasar, dan status. Company Inactive: user-nya tidak bisa login. */
  async updateCompany(companyId: string, input: CompanyUpdate) {
    await this.getCompany(companyId);
    return this.prisma.company.update({ where: { id: companyId }, data: input, select: COMPANY_SELECT });
  }

  /** Logo disimpan di folder upload company itu; logo lama dihapus setelah logo baru tersimpan. */
  async setCompanyLogo(companyId: string, file: Express.Multer.File | undefined) {
    if (!file) throw new Error('Logo is required');
    const ext = validateProductImage(file);
    const company = await this.getCompany(companyId);
    const filePath = `${companyId}/company/logo-${randomUUID()}.${ext}`;
    await this.storage.upload(filePath, file.buffer);
    const { publicUrl } = this.storage.getPublicUrl(filePath);
    try {
      const updated = await this.prisma.company.update({ where: { id: companyId }, data: { logoUrl: publicUrl }, select: COMPANY_SELECT });
      await this.removeStoredFile(company.logoUrl);
      return updated;
    } catch (error) {
      await this.storage.remove([filePath]).catch(() => undefined);
      throw error;
    }
  }

  async removeCompanyLogo(companyId: string) {
    const company = await this.getCompany(companyId);
    const updated = await this.prisma.company.update({ where: { id: companyId }, data: { logoUrl: null }, select: COMPANY_SELECT });
    await this.removeStoredFile(company.logoUrl);
    return updated;
  }

  private async removeStoredFile(url: string | null) {
    if (!url) return;
    try {
      await this.storage.remove([this.storage.getFilePathFromPublicUrl(url)]);
    } catch {
      // Berkas lama yang tidak bisa dihapus tidak menggagalkan perubahan logo.
    }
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
    // Admin aktif yang diganti ke role lain atau dinonaktifkan tidak boleh menjadi yang terakhir.
    const losesAdmin = user.role === 'owner' && user.isActive && ((input.role !== undefined && input.role !== 'owner') || input.isActive === false);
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
