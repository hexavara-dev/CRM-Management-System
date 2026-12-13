import type { Request, Response } from 'express';
import { respondWithError } from '../../infrastructure/utils/HttpErrorMapper.js';
import type { FinanceProfitLossReportUseCase } from '../../usecases/finance/FinanceProfitLossReportUseCase.js';
import { validateFinanceProfitLossQuery } from '../validation/financeProfitLoss.js';

type AuthedRequest = Request & { user?: { tenantId?: string } };

/** Endpoint /api/cost/finance/reports/profit-loss — laporan laba rugi. */
export class FinanceProfitLossReportController {
  constructor(private reportUseCase: FinanceProfitLossReportUseCase) {}

  report = async (req: Request, res: Response) => {
    try {
      const tenantId = (req as AuthedRequest).user?.tenantId;
      if (!tenantId) throw new Error('Tenant context missing');
      res.json(await this.reportUseCase.report(tenantId, validateFinanceProfitLossQuery(req.query as Record<string, unknown>)));
    } catch (error) {
      respondWithError(res, error);
    }
  };
}
