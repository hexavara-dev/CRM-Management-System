import type { Request, Response } from 'express';
import { respondWithError } from '../../infrastructure/utils/HttpErrorMapper.js';
import type { FinanceOptionsUseCase } from '../../usecases/finance/FinanceOptionsUseCase.js';
import { hasPermission } from '../middlewares/AuthMiddleware.js';

type AuthedRequest = Request & { user?: { tenantId?: string; userId?: string; role?: string } };

/** Izin yang membutuhkan pilihan rekening: catat Cost In, approve Cost Out, atau akses Finance. */
const ALLOWED = ['cost.in.create', 'cost.out.approve', 'cost.finance.view'] as const;

/** Endpoint /api/cost/finance/options — pilihan rekening & kategori pengeluaran aktif. */
export class FinanceOptionsController {
  constructor(private optionsUseCase: FinanceOptionsUseCase) {}

  options = async (req: Request, res: Response) => {
    try {
      const { tenantId, userId, role } = (req as AuthedRequest).user ?? {};
      if (!tenantId || !userId || !role) throw new Error('Tenant context missing');
      const user = { role, userId, tenantId };
      const allowed = await Promise.all(ALLOWED.map((permission) => hasPermission(user, permission)));
      if (!allowed.some(Boolean)) throw new Error('Unauthorized: tidak memiliki akses pilihan rekening');
      res.json(await this.optionsUseCase.options(tenantId));
    } catch (error) {
      respondWithError(res, error);
    }
  };
}
