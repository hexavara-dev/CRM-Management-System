import type { Request, Response } from 'express';
import { respondWithError } from '../../infrastructure/utils/HttpErrorMapper.js';
import type { FinanceLedgerUseCase } from '../../usecases/finance/FinanceLedgerUseCase.js';
import { validateFinanceLedgerQuery } from '../validation/financeLedger.js';

type AuthedRequest = Request & { user?: { tenantId?: string } };

/** Endpoint /api/cost/finance/ledger — buku besar per rekening. */
export class FinanceLedgerController {
  constructor(private ledgerUseCase: FinanceLedgerUseCase) {}

  ledger = async (req: Request, res: Response) => {
    try {
      const tenantId = (req as AuthedRequest).user?.tenantId;
      if (!tenantId) throw new Error('Tenant context missing');
      res.json(await this.ledgerUseCase.ledger(tenantId, validateFinanceLedgerQuery(req.query as Record<string, unknown>)));
    } catch (error) {
      respondWithError(res, error);
    }
  };
}
