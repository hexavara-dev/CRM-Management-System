import { jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import type { Request, Response } from 'express';
import { createAuthMiddleware, isCostOnlyPath } from '../src/presentation/middlewares/AuthMiddleware.js';

function responseMock() {
  const response: any = {};
  response.status = jest.fn().mockReturnValue(response);
  response.json = jest.fn().mockReturnValue(response);
  return response as Response;
}

describe('authMiddleware database verification', () => {
  beforeEach(() => {
    process.env.JWT_SECRET = 'test-only-jwt-secret';
  });

  it('uses the current database role instead of the stale JWT role', async () => {
    const token = jwt.sign(
      { userId: 'user-1', tenantId: 'tenant-1', role: 'owner' },
      process.env.JWT_SECRET!
    );
    const prisma = {
      user: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'user-1',
          tenantId: 'tenant-1',
          role: 'member',
        }),
      },
    };
    const request = { headers: { authorization: `Bearer ${token}` } } as Request;
    const next = jest.fn();

    await createAuthMiddleware(prisma as never)(request, responseMock(), next);

    expect((request as any).user).toEqual({
      userId: 'user-1',
      tenantId: 'tenant-1',
      role: 'member',
    });
    expect(next).toHaveBeenCalledWith();
  });

  it('rejects a valid token after its user has been deleted', async () => {
    const token = jwt.sign(
      { userId: 'user-1', tenantId: 'tenant-1', role: 'member' },
      process.env.JWT_SECRET!
    );
    const prisma = { user: { findFirst: jest.fn().mockResolvedValue(null) } };
    const request = { headers: { authorization: `Bearer ${token}` } } as Request;
    const response = responseMock();
    const next = jest.fn();

    await createAuthMiddleware(prisma as never)(request, response, next);

    expect(response.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });
});

describe('authMiddleware inactive users', () => {
  beforeEach(() => {
    process.env.JWT_SECRET = 'test-only-jwt-secret';
  });

  it('rejects the session of a deactivated user', async () => {
    const token = jwt.sign({ userId: 'user-1', tenantId: 'tenant-1', role: 'member' }, process.env.JWT_SECRET!);
    const prisma = { user: { findFirst: jest.fn().mockResolvedValue({ id: 'user-1', tenantId: 'tenant-1', role: 'member', isActive: false }) } };
    const response = responseMock();
    const next = jest.fn();
    await createAuthMiddleware(prisma as never)({ headers: { authorization: `Bearer ${token}` } } as Request, response, next);
    expect(response.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });
});

describe('authMiddleware inactive companies', () => {
  beforeEach(() => {
    process.env.JWT_SECRET = 'test-only-jwt-secret';
  });

  async function run(role: string) {
    const token = jwt.sign({ userId: 'user-1', tenantId: 'tenant-1', role }, process.env.JWT_SECRET!);
    const prisma = { user: { findFirst: jest.fn().mockResolvedValue({ id: 'user-1', tenantId: 'tenant-1', role, isActive: true, tenant: { isActive: false } }) } };
    const response = responseMock();
    const next = jest.fn();
    await createAuthMiddleware(prisma as never)({ headers: { authorization: `Bearer ${token}` } } as Request, response, next);
    return { response, next };
  }

  it('rejects users of an inactive company but not the super admin', async () => {
    const owner = await run('owner');
    expect(owner.response.status).toHaveBeenCalledWith(401);
    expect(owner.next).not.toHaveBeenCalled();
    expect((await run('super_admin')).next).toHaveBeenCalledWith();
  });
});

describe('authMiddleware super admin company access', () => {
  beforeEach(() => {
    process.env.JWT_SECRET = 'test-only-jwt-secret';
  });

  const COMPANY = '11111111-1111-4111-8111-111111111111';
  async function run(role: string, cookieCompany: string | null, company: unknown = { id: COMPANY }, template?: string | string[]) {
    const token = jwt.sign({ userId: 'user-1', tenantId: 'platform', role }, process.env.JWT_SECRET!);
    const prisma = {
      user: { findFirst: jest.fn().mockResolvedValue({ id: 'user-1', tenantId: 'platform', role }) },
      company: { findFirst: jest.fn().mockResolvedValue(company) },
    };
    const cookie = `accessToken=${token}${cookieCompany ? `; actAsCompany=${cookieCompany}` : ''}`;
    const request = { headers: { cookie, ...(template !== undefined ? { 'x-template-company': template } : {}) } } as Request;
    const response = responseMock();
    const next = jest.fn();
    await createAuthMiddleware(prisma as never)(request, response, next);
    return { request: request as any, response, next, prisma };
  }

  it('lets a super admin work inside the opened company as its admin', async () => {
    const { request, next, prisma } = await run('super_admin', COMPANY);
    expect(request.user).toEqual({ userId: 'user-1', tenantId: COMPANY, role: 'owner', superAdmin: true, actingAs: COMPANY });
    expect(prisma.company.findFirst.mock.calls[0]![0].where).toEqual({ id: COMPANY, isTemplate: false, users: { none: { role: 'super_admin' } } });
    expect(next).toHaveBeenCalledWith();
  });

  it('keeps the super admin on its own company without the cookie', async () => {
    const { request } = await run('super_admin', null);
    expect(request.user).toEqual({ userId: 'user-1', tenantId: 'platform', role: 'super_admin', superAdmin: true });
  });

  it('ignores the cookie for normal users', async () => {
    const { request, prisma } = await run('owner', COMPANY);
    expect(request.user).toEqual({ userId: 'user-1', tenantId: 'platform', role: 'owner' });
    expect(prisma.company.findFirst).not.toHaveBeenCalled();
  });

  it('rejects an unknown or platform company', async () => {
    const { response, next } = await run('super_admin', COMPANY, null);
    expect(response.status).toHaveBeenCalledWith(404);
    expect(next).not.toHaveBeenCalled();
  });

  it('opens a business category template through the template header', async () => {
    const { request, next, prisma } = await run('super_admin', COMPANY, { id: COMPANY }, COMPANY);
    expect(prisma.company.findFirst.mock.calls[0]![0].where).toEqual({ id: COMPANY, isTemplate: true });
    expect(request.user).toEqual({ userId: 'user-1', tenantId: COMPANY, role: 'owner', superAdmin: true, actingAs: COMPANY, template: true });
    expect(next).toHaveBeenCalledWith();
  });

  it('rejects a template header that is not a template, malformed, or repeated', async () => {
    for (const header of [COMPANY, 'bukan-uuid', [COMPANY, COMPANY]]) {
      const { response, next } = await run('super_admin', null, null, header);
      expect(response.status).toHaveBeenCalledWith(404);
      expect(next).not.toHaveBeenCalled();
    }
  });

  it('ignores the template header for normal users', async () => {
    const { request, prisma } = await run('owner', null, { id: COMPANY }, COMPANY);
    expect(request.user).toEqual({ userId: 'user-1', tenantId: 'platform', role: 'owner' });
    expect(prisma.company.findFirst).not.toHaveBeenCalled();
  });
});

describe('authMiddleware cost management roles', () => {
  beforeEach(() => {
    process.env.JWT_SECRET = 'test-only-jwt-secret';
  });

  async function run(role: string, originalUrl: string) {
    const token = jwt.sign({ userId: 'user-1', tenantId: 'tenant-1', role }, process.env.JWT_SECRET!);
    const prisma = { user: { findFirst: jest.fn().mockResolvedValue({ id: 'user-1', tenantId: 'tenant-1', role, isActive: true, tenant: { isActive: true } }) } };
    const response = responseMock();
    const next = jest.fn();
    await createAuthMiddleware(prisma as never)({ headers: { authorization: `Bearer ${token}` }, originalUrl } as Request, response, next);
    return { allowed: next.mock.calls.length === 1, status: (response.status as jest.Mock).mock.calls[0]?.[0] };
  }

  it.each(['project_manager', 'mandor'])('keeps %s out of the CRM endpoints', async (role) => {
    for (const url of ['/api/lead', '/api/lead/1', '/api/deal/1/payments', '/api/products', '/api/customers/1/profile', '/api/statistics', '/api/admin/users', '/api/roles']) {
      expect(await run(role, url)).toEqual({ allowed: false, status: 403 });
    }
  });

  it.each(['project_manager', 'mandor'])('lets %s use auth, Cost Management and uploads', async (role) => {
    for (const url of ['/api/auth/me', '/api/auth/me/password', '/api/cost', '/api/cost/projects?page=1', '/uploads/tenant-1/cost/nota.jpg']) {
      expect((await run(role, url)).allowed).toBe(true);
    }
  });

  it('does not change anything for admins and sales', async () => {
    for (const role of ['owner', 'member']) {
      expect((await run(role, '/api/lead')).allowed).toBe(true);
      expect((await run(role, '/api/products')).allowed).toBe(true);
    }
  });

  it('matches only real Cost Management prefixes', () => {
    expect(isCostOnlyPath('/api/costing')).toBe(false);
    expect(isCostOnlyPath('/api/authx')).toBe(false);
    expect(isCostOnlyPath('/api/cost/../lead')).toBe(false);
    expect(isCostOnlyPath('/uploads')).toBe(false);
    expect(isCostOnlyPath('/api/cost?x=/api/lead')).toBe(true);
  });
});