import type { Request, Response, NextFunction } from 'express';
import type { PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { prisma } from '../../infrastructure/database/prisma.js';
import { isCostOnlyRole } from '../../usecases/auth/defaultRolePermissions.js';

const SUPER_ADMIN = 'super_admin';
/** Cookie berisi id company yang sedang dibuka super admin. */
export const ACT_AS_COOKIE = 'actAsCompany';
/** Header berisi id company template yang sedang diatur super admin (huruf kecil, sesuai req.headers). */
export const TEMPLATE_HEADER = 'x-template-company';

export const createAuthMiddleware = (prismaClient: PrismaClient) => async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) return next(new Error('Missing JWT_SECRET environment variable'));
  const cookieHeader = req.headers.cookie;
  const cookieValue = (name: string) =>
    cookieHeader
      ?.split(';')
      .map((cookie) => cookie.trim())
      .find((cookie) => cookie.startsWith(`${name}=`))
      ?.slice(name.length + 1);
  const encodedCookieToken = cookieValue('accessToken');
  let cookieToken: string | undefined;
  if (encodedCookieToken) {
    try {
      cookieToken = decodeURIComponent(encodedCookieToken);
    } catch {
      return res.status(401).json({ error: 'Sesi Anda telah berakhir. Silakan masuk kembali.' });
    }
  }
  let accessToken = cookieToken || req.headers.authorization;

  if (!accessToken) {
    return res.status(401).json({ error: 'Sesi Anda telah berakhir. Silakan masuk kembali.' });
  }

  while (accessToken.toLowerCase().startsWith('bearer ')) {
    accessToken = accessToken.substring(7).trim();
  }

  accessToken = accessToken.replace(/^"|"$/g, '').replace(/^'|'$/g, '');

  let decodedAccessToken: jwt.JwtPayload;
  try {
    const decoded = jwt.verify(accessToken, jwtSecret);
    if (
      typeof decoded !== 'object' ||
      typeof decoded.userId !== 'string' ||
      typeof decoded.tenantId !== 'string'
    ) throw new Error('Invalid token payload');
    decodedAccessToken = decoded;
  } catch {
    return res.status(401).json({ error: 'Sesi Anda telah berakhir. Silakan masuk kembali.' });
  }

  try {
    const user = await prismaClient.user.findFirst({
      where: { id: decodedAccessToken.userId, tenantId: decodedAccessToken.tenantId },
      select: { id: true, tenantId: true, role: true, isActive: true, tenant: { select: { isActive: true } } },
    });
    if (!user) return res.status(401).json({ error: 'Sesi Anda telah berakhir. Silakan masuk kembali.' });
    // Menonaktifkan user langsung memutus sesinya, tanpa menunggu token kedaluwarsa.
    if (user.isActive === false) return res.status(401).json({ error: 'Akun Anda tidak aktif. Hubungi administrator.' });
    // Company Inactive memutus semua user-nya; super admin tidak terpengaruh.
    if (user.role !== SUPER_ADMIN && user.tenant?.isActive === false) {
      return res.status(401).json({ error: 'Company Anda tidak aktif. Hubungi administrator.' });
    }
    // Project Manager dan Mandor hanya untuk Cost Management. Banyak endpoint CRM belum memakai requirePermission dan
    // menganggap selain owner sebagai Sales, jadi role ini dibatasi ke daftar jalur yang diizinkan.
    if (isCostOnlyRole(user.role) && !isCostOnlyPath(req.originalUrl ?? req.url ?? '')) {
      return res.status(403).json({ error: 'Anda tidak memiliki akses untuk melakukan tindakan ini.' });
    }

    // Super admin bisa membuka company lain (cookie actAsCompany) dengan hak Admin Perusahaan.
    // Hanya berlaku untuk akun super_admin; role asli tetap tersedia lewat superAdmin.
    if (user.role === SUPER_ADMIN) {
      // Halaman "Atur Template" mengirim header ini; hanya company template kategori bisnis yang bisa dibuka.
      const templateHeader = req.headers[TEMPLATE_HEADER];
      if (templateHeader !== undefined) {
        const templateId = Array.isArray(templateHeader) ? undefined : templateHeader;
        const template = templateId && /^[0-9a-f-]{36}$/i.test(templateId)
          ? await prismaClient.company.findFirst({ where: { id: templateId, isTemplate: true }, select: { id: true } })
          : null;
        if (!template) return res.status(404).json({ error: 'Template kategori bisnis tidak ditemukan.' });
        (req as any).user = { userId: user.id, tenantId: template.id, role: 'owner', superAdmin: true, actingAs: template.id, template: true };
        return next();
      }
      const companyId = cookieValue(ACT_AS_COOKIE);
      if (companyId && /^[0-9a-f-]{36}$/i.test(companyId)) {
        // Template tidak dibuka lewat "Buka Company", hanya lewat halaman Atur Template.
        const company = await prismaClient.company.findFirst({
          where: { id: companyId, isTemplate: false, users: { none: { role: SUPER_ADMIN } } },
          select: { id: true },
        });
        if (!company) return res.status(404).json({ error: 'Company yang dibuka tidak ditemukan.' });
        (req as any).user = { userId: user.id, tenantId: company.id, role: 'owner', superAdmin: true, actingAs: company.id };
        return next();
      }
    }

    (req as any).user = {
      userId: user.id,
      tenantId: user.tenantId,
      role: user.role,
      ...(user.role === SUPER_ADMIN ? { superAdmin: true } : {}),
    };
    return next();
  } catch (error) {
    return next(error);
  }
};

export const authMiddleware = createAuthMiddleware(prisma);

/** Jalur yang boleh diakses role Cost Management: akun sendiri, modul Cost Management, dan file upload company-nya. */
const COST_ONLY_PATHS = [/^\/api\/auth(\/|$)/, /^\/api\/cost(\/|$)/, /^\/uploads\//];

export function isCostOnlyPath(url: string) {
  const path = url.split('?')[0] ?? '';
  // Jalur dengan ".." ditolak agar tidak bisa keluar dari prefix yang diizinkan.
  if (path.includes('..')) return false;
  return COST_ONLY_PATHS.some((pattern) => pattern.test(path));
}

/** Endpoint pengelolaan company: memeriksa akun super admin, termasuk saat sedang membuka company lain. */
export const requireSuperAdmin = (req: Request, res: Response, next: NextFunction) => {
  if ((req as any).user?.superAdmin !== true) {
    return res.status(403).json({ error: 'Anda tidak memiliki akses untuk melakukan tindakan ini.' });
  }
  next();
};

/**
 * Rute Super Admin per company (`:companyId`): company harus ada dan bukan company platform Super Admin.
 * Dipasang setelah requireSuperAdmin.
 */
export const requireManagedCompany = async (req: Request, res: Response, next: NextFunction) => {
  const companyId = req.params.companyId;
  if (typeof companyId !== 'string' || !/^[0-9a-f-]{36}$/i.test(companyId)) {
    return res.status(400).json({ error: 'companyId tidak valid.' });
  }
  try {
    // Company template kategori bisnis tidak dikelola dari sini (dibuka lewat "Atur Template").
    const company = await prisma.company.findFirst({
      where: { id: companyId, isTemplate: false, users: { none: { role: SUPER_ADMIN } } },
      select: { id: true },
    });
    if (!company) return res.status(404).json({ error: 'Company tidak ditemukan.' });
    next();
  } catch (error) {
    next(error);
  }
};

export const requireRole = (role: string) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if ((req as any).user.role !== role) {
      return res.status(403).json({ error: 'Anda tidak memiliki akses untuk melakukan tindakan ini.' });
    }
    next();
  };
};

/** Memeriksa permission RBAC berdasarkan role code yang tersimpan pada user. */
export const requirePermission = (permissionCode: string) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    const role = (req as any).user?.role;
    const userId = (req as any).user?.userId;
    const companyId = (req as any).user?.tenantId;
    if (typeof role !== 'string' || typeof userId !== 'string' || typeof companyId !== 'string') {
      return res.status(403).json({ error: 'Anda tidak memiliki akses untuk melakukan tindakan ini.' });
    }

    try {
      if (!(await hasPermission({ role, userId, tenantId: companyId }, permissionCode))) {
        return res.status(403).json({ error: 'Anda tidak memiliki akses untuk melakukan tindakan ini.' });
      }
      next();
    } catch (error) {
      next(error);
    }
  };
};

/**
 * Konfigurasi pipeline: Leads Pipeline dan Deals Pipeline punya permission sendiri.
 * Entity diambil dari body (create/reorder) atau dari fase yang diubah (update/delete) dalam tenant yang sama.
 */
export const requirePipelinePermission = (action: 'view' | 'manage') => {
  return async (req: Request, res: Response, next: NextFunction) => {
    const user = (req as any).user;
    if (typeof user?.role !== 'string' || typeof user?.userId !== 'string' || typeof user?.tenantId !== 'string') {
      return res.status(403).json({ error: 'Anda tidak memiliki akses untuk melakukan tindakan ini.' });
    }
    try {
      let entity: unknown = req.body?.entity;
      const id = req.params?.id;
      if (typeof id === 'string' && id !== 'reorder') {
        const stage = await prisma.stage.findFirst({ where: { id, tenantId: user.tenantId }, select: { entityType: true } });
        if (!stage) return res.status(404).json({ error: 'Fase pipeline tidak ditemukan.' });
        entity = stage.entityType;
      }
      if (entity !== 'lead' && entity !== 'deal') {
        return res.status(400).json({ error: 'Jenis pipeline harus lead atau deal.' });
      }
      const code = `crm-config.${entity === 'lead' ? 'lead' : 'deal'}-pipeline.${action}`;
      if (!(await hasPermission(user, code))) {
        return res.status(403).json({ error: 'Anda tidak memiliki akses untuk melakukan tindakan ini.' });
      }
      next();
    } catch (error) {
      next(error);
    }
  };
};

/** Override per user didahulukan; jika tidak ada, mengikuti permission role di company tersebut. */
export async function hasPermission(user: { role: string; userId: string; tenantId: string }, permissionCode: string) {
  const { role, userId, tenantId: companyId } = user;
  const permission = await prisma.permission.findUnique({ where: { code: permissionCode }, select: { id: true } });
  if (!permission) return false;

  const override = await prisma.userPermission.findUnique({
    where: { companyId_userId_permissionId: { companyId, userId, permissionId: permission.id } },
    select: { isAllowed: true },
  });
  if (override) return override.isAllowed;

  const roleRecord = await prisma.role.findUnique({ where: { code: role }, select: { id: true } });
  if (!roleRecord) return false;
  const rolePermission = await prisma.rolePermission.findUnique({
    where: { companyId_roleId_permissionId: { companyId, roleId: roleRecord.id, permissionId: permission.id } },
    select: { permissionId: true },
  });
  return Boolean(rolePermission);
}
