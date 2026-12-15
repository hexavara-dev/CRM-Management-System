import type { Request, Response } from 'express';
import { respondWithError } from '../../infrastructure/utils/HttpErrorMapper.js';
import type { FinanceCashBankReportUseCase } from '../../usecases/finance/FinanceCashBankReportUseCase.js';
import { validateFinanceCashBankReportQuery } from '../validation/financeCashBankReport.js';

type AuthedRequest = Request & { user?: { tenantId?: string } };

/** Endpoint /api/cost/finance/reports/cash-bank — laporan kas & bank. */
export class FinanceCashBankReportController {
  constructor(private reportUseCase: FinanceCashBankReportUseCase) {}

  report = async (req: Request, res: Response) => {
    try {
      const tenantId = (req as AuthedRequest).user?.tenantId;
      if (!tenantId) throw new Error('Tenant context missing');
      res.json(await this.reportUseCase.report(tenantId, validateFinanceCashBankReportQuery(req.query as Record<string, unknown>)));
    } catch (error) {
      respondWithError(res, error);
    }
  };
}
