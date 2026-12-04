import type { NextFunction, Request, Response } from 'express';

export function uploadTenantAccessMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const tenantId = (req as any).user?.tenantId;
  if (!tenantId) return res.status(401).json({ error: 'Sesi Anda telah berakhir. Silakan masuk kembali.' });
  // Super admin berhak atas data seluruh company, termasuk logo company di Kelola Company.
  if ((req as any).user?.superAdmin === true) return next();

  const encodedTenantSegment = req.path.split('/').filter(Boolean)[0];
  if (!encodedTenantSegment) return res.status(404).json({ error: 'File tidak ditemukan.' });

  let pathTenantId: string;
  try {
    pathTenantId = decodeURIComponent(encodedTenantSegment);
  } catch {
    return res.status(400).json({ error: 'File tidak dapat diakses.' });
  }

  if (pathTenantId !== tenantId) {
    return res.status(404).json({ error: 'File tidak ditemukan.' });
  }

  return next();
}
