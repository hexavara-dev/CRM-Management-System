import { jest } from '@jest/globals';
import { SuperAdminUseCase } from '../src/usecases/admin/SuperAdminUseCase.js';
import { validateCompanyCreate, validateCompanyUserCreate, validateCompanyUserUpdate } from '../src/presentation/validation/superAdmin.js';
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
    attribute: { createMany: fn({}) },
    financingBank: { createMany: fn({}) },
  };
  const prisma = {
    company: { findMany: fn([company]), findFirst: fn('company' in over ? over.company : company) },
    user: {
      groupBy: fn([{ tenantId: 'c-1', role: 'owner', _count: { _all: 1 } }, { tenantId: 'c-1', role: 'member', _count: { _all: 3 } }]),
      findMany: fn([]),
      findFirst: jest.fn(async ({ where }: any) => (where.email ? (over.email ?? null) : ('user' in over ? over.user : { id: 'u-1', role: 'member' }))),
      create: jest.fn(async ({ data }: any) => ({ id: 'u-new', ...data })),
      update: jest.fn(async ({ data }: any) => ({ id: 'u-1', ...data })),
      delete: fn({}),
      count: fn(over.otherAdmins ?? 1),
    },
    $transaction: jest.fn(async (action: any) => action(tx)),
  };
  return { prisma, tx, useCase: new SuperAdminUseCase(prisma as never) };
}

describe('SuperAdminUseCase', () => {
  it('lists managed companies without the platform company and counts admins and sales', async () => {
    const { prisma, useCase } = setup();
    const [row] = await useCase.listCompanies();
    expect(prisma.company.findMany.mock.calls[0]![0].where).toEqual({ users: { none: { role: 'super_admin' } } });
    expect(row).toMatchObject({ id: 'c-1', adminCount: 1, salesCount: 3 });
  });

  it('creates a company with its first admin and the default data in one transaction', async () => {
    const { prisma, tx, useCase } = setup();
    const result = await useCase.createCompany('Ampro', { name: 'Admin', email: 'a@ampro.id', password: 'rahasia123' });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    const data = tx.user.create.mock.calls[0]![0].data;
    expect(data).toMatchObject({ tenantId: 'c-1', email: 'a@ampro.id', role: 'owner' });
    expect(data.password).not.toBe('rahasia123');
    for (const model of [tx.status, tx.leadActivityType, tx.attribute, tx.financingBank]) expect(model.createMany).toHaveBeenCalled();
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
    expect(prisma.user.findFirst.mock.calls.at(-1)![0].where.role).toEqual({ in: ['owner', 'member'] });
  });

  it('keeps at least one company admin', async () => {
    const owner = { user: { id: 'u-1', role: 'owner' }, otherAdmins: 0 };
    await expect(setup(owner).useCase.updateUser('c-1', 'u-1', { role: 'member' })).rejects.toThrow(/at least one company admin/);
    await expect(setup(owner).useCase.deleteUser('c-1', 'u-1')).rejects.toThrow(/at least one company admin/);
    const ok = setup({ ...owner, otherAdmins: 1 });
    await ok.useCase.deleteUser('c-1', 'u-1');
    expect(ok.prisma.user.delete).toHaveBeenCalledWith({ where: { id: 'u-1' } });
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
      .toEqual({ name: 'Ampro', admin: { name: 'A', email: 'a@ampro.id', password: 'rahasia123' } });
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
