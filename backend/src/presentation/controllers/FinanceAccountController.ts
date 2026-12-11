import type { Request, Response } from 'express';
import { respondWithError } from '../../infrastructure/utils/HttpErrorMapper.js';
import type { FinanceAccountUseCase } from '../../usecases/finance/FinanceAccountUseCase.js';
import { validateFinanceAccountInput, validateFinanceAccountQuery } from '../validation/financeAccount.js';

type AuthedRequest = Request & { user?: { tenantId?: string } };

function handle(fn: (req: Request, res: Response, tenantId: string) => Promise<void>) {
  return async (req: Request, res: Response) => {
    try {
      const tenantId = (req as AuthedRequest).user?.tenantId;
      if (!tenantId) throw new Error('Tenant context missing');
      await fn(req, res, tenantId);
    } catch (error) {
      respondWithError(res, error);
    }
  };
}

/** Endpoint /api/cost/finance/accounts — master rekening kas & bank. */
export class FinanceAccountController {
  constructor(private accounts: FinanceAccountUseCase) {}

  list = handle(async (req, res, tenantId) => {
    res.json(await this.accounts.list(tenantId, validateFinanceAccountQuery(req.query as Record<string, unknown>)));
  });

  create = handle(async (req, res, tenantId) => {
    res.status(201).json(await this.accounts.create(tenantId, validateFinanceAccountInput(req.body)));
  });

  update = handle(async (req, res, tenantId) => {
    res.json(await this.accounts.update(tenantId, String(req.params.id), validateFinanceAccountInput(req.body, true)));
  });

  remove = handle(async (req, res, tenantId) => {
    res.json(await this.accounts.remove(tenantId, String(req.params.id)));
  });
}
