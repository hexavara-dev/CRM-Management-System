import { jest } from '@jest/globals';
import { SuperAdminUseCase } from '../src/usecases/admin/SuperAdminUseCase.js';
import { validateCompanyCreate, validateCompanyUpdate, validateCompanyUserCreate, validateCompanyUserUpdate, validateUserListQuery } from '../src/presentation/validation/superAdmin.js';
import { requireSuperAdmin } from '../src/presentation/middlewares/AuthMiddleware.js';

type Mock = jest.Mock<(...args: any[]) => any>;
const fn = (value?: unknown): Mock => jest.fn<(...args: any[]) => any>().mockResolvedValue(value);

const company = { id: 'c-1', name: 'Ampro', plan: 'free', createdAt: new Date() };

function setup(over: { company?: unknown; user?: unknown; email?: unknown; otherAdmins?: number } = {}) {
  const tx = {
    company: { create: fn(company) },
    user: { create: jest.fn(async ({ data }: any) => ({ id: 'u-new', ...data })) },
    status: { createMany: fn({}) },
    leadActivityType: { createMany: fn({}) },
    leadArchiveCategory: { createMany: fn({}) },
    projectFacility: { createMany: fn({}) },
    financingBank: { createMany: fn({}) },
    role: { findMany: fn([{ id: 'r-owner', code: 'owner' }]) },
    permission: { findMany: fn([{ id: 'p-1', code: 'leads.view' }]) },
    rolePermission: { createMany: fn({}) },
  };
  const prisma = {
    company: {
      findMany: fn([company]),
      findFirst: fn('company' in over ? over.company : company),
      update: jest.fn(async ({ data }: any) => ({ ...company, ...data })),
    },
    user: {
      groupBy: fn([{ tenantId: 'c-1', role: 'owner', _count: { _all: 1 } }, { tenantId: 'c-1', role: 'member', _count: { _all: 3 } }]),
      findMany: fn([]),
      findFirst: jest.fn(async ({ where }: any) => (where.email ? (over.email ?? null) : ('user' in over ? over.user : { id: 'u-1', role: 'member', isActive: true }))),
      create: jest.fn(async ({ data }: any) => ({ id: 'u-new', ...data })),
      update: jest.fn(async ({ data }: any) => ({ id: 'u-1', ...data })),
      delete: fn({}),
      count: fn(over.otherAdmins ?? 1),
    },
    $transaction: jest.fn(async (action: any) => action(tx)),
  };
  const storage = {
    upload: fn(undefined),
    remove: fn(undefined),
    getPublicUrl: (path: string) => ({ publicUrl: `http://api/uploads/${path}` }),
    getFilePathFromPublicUrl: (url: string) => url.replace('http://api/uploads/', ''),
  };
  return { prisma, tx, storage, useCase: new SuperAdminUseCase(prisma as never, storage as never) };
}

describe('SuperAdminUseCase', () => {
  it('lists managed companies without the platform company and counts admins and sales', async () => {
    const { prisma, useCase } = setup();
    const [row] = await useCase.listCompanies();
    expect(prisma.company.findMany.mock.calls[0]![0].where).toEqual({ isTemplate: false, users: { none: { role: 'super_admin' } } });
    expect(row).toMatchObject({ id: 'c-1', adminCount: 1, salesCount: 3 });
  });

  it('creates a company with its first admin and the default data in one transaction', async () => {
    const { prisma, tx, useCase } = setup();
    const result = await useCase.createCompany('Ampro', { name: 'Admin', email: 'a@ampro.id', password: 'rahasia123' });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    const data = tx.user.create.mock.calls[0]![0].data;
    expect(data).toMatchObject({ tenantId: 'c-1', email: 'a@ampro.id', role: 'owner' });
    expect(data.password).not.toBe('rahasia123');
    for (const model of [tx.status, tx.leadActivityType, tx.projectFacility, tx.financingBank, tx.rolePermission]) expect(model.createMany).toHaveBeenCalled();
    expect(result.users).toHaveLength(1);
  });

  it('rejects an email that is already registered', async () => {
    const { prisma, useCase } = setup({ email: { id: 'x' } });
    await expect(useCase.createUser('c-1', { name: 'S', email: 'x@y.id', password: 'rahasia123', role: 'member' })).rejects.toThrow(/already registered/);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('does not manage the platform company or super admin accounts', async () => {
    await expect(setup({ company: null }).useCase.getCompany('platform')).rejects.toThrow(/Company not found/);
    const { prisma, useCase } = setup({ user: null });
    await expect(useCase.updateUser('c-1', 'super', { name: 'X' })).rejects.toThrow(/User not found/);
    expect(prisma.user.findFirst.mock.calls.at(-1)![0].where.role).toEqual({ in: ['owner', 'member', 'project_manager', 'mandor'] });
  });

  it('keeps at least one company admin', async () => {
    const owner = { user: { id: 'u-1', role: 'owner', isActive: true }, otherAdmins: 0 };
    await expect(setup(owner).useCase.updateUser('c-1', 'u-1', { role: 'member' })).rejects.toThrow(/at least one active company admin/);
    for (const role of ['project_manager', 'mandor'] as const) {
      await expect(setup(owner).useCase.updateUser('c-1', 'u-1', { role })).rejects.toThrow(/at least one active company admin/);
    }
    await expect(setup(owner).useCase.deleteUser('c-1', 'u-1')).rejects.toThrow(/at least one active company admin/);
    const ok = setup({ ...owner, otherAdmins: 1 });
    await ok.useCase.deleteUser('c-1', 'u-1');
    expect(ok.prisma.user.delete).toHaveBeenCalledWith({ where: { id: 'u-1' } });
  });

  it('does not let the last active admin be deactivated, but deactivates sales', async () => {
    const owner = { user: { id: 'u-1', role: 'owner', isActive: true }, otherAdmins: 0 };
    await expect(setup(owner).useCase.updateUser('c-1', 'u-1', { isActive: false })).rejects.toThrow(/at least one active company admin/);
    const sales = setup();
    await sales.useCase.updateUser('c-1', 'u-1', { isActive: false });
    expect(sales.prisma.user.update.mock.calls[0]![0].data).toEqual({ isActive: false });
    expect(sales.prisma.user.count).not.toHaveBeenCalled();
  });

  it('changes role, name and password of a sales user', async () => {
    const { prisma, useCase } = setup();
    await useCase.updateUser('c-1', 'u-1', { name: 'Baru', role: 'owner', password: 'rahasia123' });
    const data = prisma.user.update.mock.calls[0]![0].data;
    expect(data).toMatchObject({ name: 'Baru', role: 'owner' });
    expect(data.password).toMatch(/^\$2/);
  });
});

describe('super admin validation', () => {
  it('reads valid input and trims names and emails', () => {
    expect(validateCompanyCreate({ name: ' Ampro ', adminName: 'A', adminEmail: ' a@ampro.id ', adminPassword: 'rahasia123' }))
      .toEqual({ profile: {}, businessCategoryId: null, name: 'Ampro', admin: { name: 'A', email: 'a@ampro.id', password: 'rahasia123' } });
    expect(validateCompanyUserCreate({ name: 'S', email: 's@ampro.id', password: 'rahasia123', role: 'member' }).role).toBe('member');
  });

  it('rejects super admin role, short passwords, bad emails and empty updates', () => {
    expect(() => validateCompanyUserCreate({ name: 'S', email: 's@ampro.id', password: 'rahasia123', role: 'super_admin' })).toThrow(/role must be one of/);
    expect(() => validateCompanyUserUpdate({ role: 'super_admin' })).toThrow(/role must be one of/);
    expect(() => validateCompanyUserUpdate({ password: 'pendek' })).toThrow(/at least 8/);
    expect(() => validateCompanyUserCreate({ name: 'S', email: 'bukan-email', password: 'rahasia123', role: 'member' })).toThrow(/valid email/);
    expect(() => validateCompanyUserUpdate({})).toThrow(/At least one supported field/);
  });
});

describe('super admin route guard', () => {
  it('only lets super admins through', () => {
    const guard = requireSuperAdmin;
    for (const role of ['owner', 'member']) {
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() } as any;
      const next = jest.fn();
      guard({ user: { role } } as any, res, next as never);
      expect(res.status).toHaveBeenCalledWith(403);
      expect(next).not.toHaveBeenCalled();
    }
    const next = jest.fn();
    guard({ user: { role: 'owner', superAdmin: true } } as any, {} as any, next as never);
    expect(next).toHaveBeenCalled();
  });
});

describe('super admin user list', () => {
  it('lists company users across companies with filters and pagination', async () => {
    const { prisma, useCase } = setup();
    prisma.user.count.mockResolvedValue(23);
    prisma.user.findMany.mockResolvedValue([
      { id: 'u-1', name: 'Siti', email: 's@a.id', role: 'member', isActive: true, createdAt: new Date(), tenant: { id: 'c-1', name: 'Ampro' } },
    ]);
    const result = await useCase.listUsers({ page: 3, limit: 10, search: ' siti ', companyId: 'c-1', role: 'member', status: 'inactive' });
    const args = prisma.user.findMany.mock.calls[0]![0];
    expect(args.where).toEqual({
      role: 'member',
      tenant: { isTemplate: false, users: { none: { role: 'super_admin' } }, id: 'c-1' },
      isActive: false,
      OR: [{ name: { contains: 'siti' } }, { email: { contains: 'siti' } }],
    });
    expect([args.skip, args.take]).toEqual([20, 10]);
    expect(result.data[0]).toMatchObject({ id: 'u-1', company: { id: 'c-1', name: 'Ampro' } });
    expect(result.meta).toEqual({ page: 3, limit: 10, total: 23, totalPages: 3 });
  });

  it('never lists super admins and validates the query', async () => {
    const { prisma, useCase } = setup();
    prisma.user.count.mockResolvedValue(0);
    await useCase.listUsers({ page: 1, limit: 10 });
    expect(prisma.user.findMany.mock.calls[0]![0].where.role).toEqual({ in: ['owner', 'member', 'project_manager', 'mandor'] });
    expect(() => validateUserListQuery({ role: 'super_admin' })).toThrow(/role must be one of/);
    expect(() => validateUserListQuery({ status: 'deleted' })).toThrow(/status must be one of/);
    expect(() => validateUserListQuery({ companyId: 'x; drop' })).toThrow(/Invalid companyId/);
    expect(() => validateUserListQuery({ limit: '500' })).toThrow(/at most 100/);
    expect(validateUserListQuery({ page: '2', role: '', search: ' a ' })).toMatchObject({ page: 2, limit: 10, role: undefined, search: 'a' });
  });
});

describe('super admin company profile', () => {
  const png = { mimetype: 'image/png', buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2]) } as Express.Multer.File;

  it('updates name, basic information and status of a managed company', async () => {
    const { prisma, useCase } = setup();
    await useCase.updateCompany('c-1', { name: 'Ampro Baru', email: 'info@ampro.id', phone: null, isActive: false });
    expect(prisma.company.update.mock.calls[0]![0]).toMatchObject({
      where: { id: 'c-1' },
      data: { name: 'Ampro Baru', email: 'info@ampro.id', phone: null, isActive: false },
    });
    await expect(setup({ company: null }).useCase.updateCompany('platform', { name: 'X' })).rejects.toThrow(/Company not found/);
  });

  it('stores the logo in the company folder and removes the old one', async () => {
    const { prisma, storage, useCase } = setup({ company: { ...company, logoUrl: 'http://api/uploads/c-1/company/old.png' } });
    const result = await useCase.setCompanyLogo('c-1', png);
    expect(storage.upload.mock.calls[0]![0]).toMatch(/^c-1\/company\/logo-.+\.png$/);
    expect(result.logoUrl).toMatch(/^http:\/\/api\/uploads\/c-1\/company\/logo-/);
    expect(storage.remove).toHaveBeenCalledWith(['c-1/company/old.png']);
    await expect(useCase.setCompanyLogo('c-1', { ...png, mimetype: 'application/pdf' } as never)).rejects.toThrow(/Unsupported file type/);
    await expect(useCase.setCompanyLogo('c-1', undefined)).rejects.toThrow(/Logo is required/);
    expect(prisma.company.update).toHaveBeenCalledTimes(1);
  });

  it('validates company input', () => {
    expect(validateCompanyUpdate({ email: '', phone: ' +62 812-3456 ', address: ' Jl. Mawar ' })).toEqual({ email: null, phone: '+62 812-3456', address: 'Jl. Mawar' });
    expect(() => validateCompanyUpdate({ email: 'bukan-email' })).toThrow(/valid company email/);
    expect(() => validateCompanyUpdate({ phone: 'abc' })).toThrow(/Invalid phone/);
    expect(() => validateCompanyUpdate({ logoUrl: 'x' })).toThrow(/Unsupported field/);
    expect(validateCompanyCreate({ name: 'A', adminName: 'B', adminEmail: 'b@a.id', adminPassword: 'rahasia123', email: 'info@a.id' }).profile).toEqual({ email: 'info@a.id' });
  });
});

describe('super admin cost management roles', () => {
  it('accepts the Project Manager and Mandor roles for company users', () => {
    for (const role of ['project_manager', 'mandor']) {
      expect(validateCompanyUserCreate({ name: 'S', email: 's@ampro.id', password: 'rahasia123', role }).role).toBe(role);
      expect(validateCompanyUserUpdate({ role }).role).toBe(role);
      expect(validateUserListQuery({ role }).role).toBe(role);
    }
  });

  it('turns a sales user into a mandor without an admin check', async () => {
    const { prisma, useCase } = setup();
    await useCase.updateUser('c-1', 'u-1', { role: 'mandor' });
    expect(prisma.user.update.mock.calls[0]![0].data).toEqual({ role: 'mandor' });
    expect(prisma.user.count).not.toHaveBeenCalled();
  });
});
