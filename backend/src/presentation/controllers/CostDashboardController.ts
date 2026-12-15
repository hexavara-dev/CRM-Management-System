import type { Request, Response } from 'express';
import { respondWithError } from '../../infrastructure/utils/HttpErrorMapper.js';
import type { CostDashboardUseCase } from '../../usecases/cost/CostDashboardUseCase.js';
import { hasPermission } from '../middlewares/AuthMiddleware.js';
import { validateCostDashboardQuery } from '../validation/costDashboard.js';

type AuthedRequest = Request & { user?: { tenantId?: string; userId?: string; role?: string } };

/** Endpoint /api/cost/dashboard — ringkasan biaya, progres, dan status proyek. */
export class CostDashboardController {
  constructor(private dashboard: CostDashboardUseCase) {}

  overview = async (req: Request, res: Response) => {
    try {
      const { tenantId, userId, role } = (req as AuthedRequest).user ?? {};
      if (!tenantId || !userId || !role) throw new Error('Tenant context missing');
      const user = { role, userId, tenantId };
      const [seeAll, canViewFinance] = await Promise.all([hasPermission(user, 'cost.projects.manage'), hasPermission(user, 'cost.finance.view')]);
      const filters = validateCostDashboardQuery(req.query as Record<string, unknown>);
      res.json(await this.dashboard.overview({ tenantId, userId, seeAll, canViewFinance }, filters));
    } catch (error) {
      respondWithError(res, error);
    }
  };
}
