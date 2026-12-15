import type { Request, Response } from 'express';
import { respondWithError } from '../../infrastructure/utils/HttpErrorMapper.js';
import type { FinanceExpenseCategoryUseCase } from '../../usecases/finance/FinanceExpenseCategoryUseCase.js';
import { validateFinanceExpenseCategoryInput, validateFinanceExpenseCategoryQuery } from '../validation/financeExpenseCategory.js';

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

/** Endpoint /api/cost/finance/expense-categories — master kategori pengeluaran. */
export class FinanceExpenseCategoryController {
  constructor(private categories: FinanceExpenseCategoryUseCase) {}

  list = handle(async (req, res, tenantId) => {
    res.json(await this.categories.list(tenantId, validateFinanceExpenseCategoryQuery(req.query as Record<string, unknown>)));
  });

  create = handle(async (req, res, tenantId) => {
    res.status(201).json(await this.categories.create(tenantId, validateFinanceExpenseCategoryInput(req.body)));
  });

  update = handle(async (req, res, tenantId) => {
    res.json(await this.categories.update(tenantId, String(req.params.id), validateFinanceExpenseCategoryInput(req.body, true)));
  });

  remove = handle(async (req, res, tenantId) => {
    res.json(await this.categories.remove(tenantId, String(req.params.id)));
  });
}
