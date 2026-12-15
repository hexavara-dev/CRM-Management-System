import type { Request, Response } from 'express';
import { respondWithError } from '../../infrastructure/utils/HttpErrorMapper.js';
import type { FinanceTransactionActor, FinanceTransactionUseCase } from '../../usecases/finance/FinanceTransactionUseCase.js';
import { hasPermission } from '../middlewares/AuthMiddleware.js';
import {
  validateFinanceTransactionFiles,
  validateFinanceTransactionInput,
  validateFinanceTransactionQuery,
  validateFinanceTransactionReject,
} from '../validation/financeTransaction.js';

type AuthedRequest = Request & { user?: { tenantId?: string; userId?: string; role?: string }; files?: Express.Multer.File[] };

/** Konteks dari JWT; hak kelola dihitung dari permission di server. */
async function actorOf(req: AuthedRequest): Promise<FinanceTransactionActor> {
  const { tenantId, userId, role } = req.user ?? {};
  if (!tenantId || !userId || !role) throw new Error('Tenant context missing');
  return { tenantId, userId, canManage: await hasPermission({ role, userId, tenantId }, 'cost.finance.manage') };
}

function handle(fn: (req: AuthedRequest, res: Response, actor: FinanceTransactionActor) => Promise<void>) {
  return async (req: Request, res: Response) => {
    try {
      await fn(req as AuthedRequest, res, await actorOf(req as AuthedRequest));
    } catch (error) {
      respondWithError(res, error);
    }
  };
}

const idOf = (req: Request) => String(req.params.id);

/** Endpoint /api/cost/finance/transactions — transaksi kas & bank dan konfirmasinya. */
export class FinanceTransactionController {
  constructor(private transactions: FinanceTransactionUseCase) {}

  list = handle(async (req, res, actor) => {
    res.json(await this.transactions.list(actor, validateFinanceTransactionQuery(req.query as Record<string, unknown>)));
  });

  detail = handle(async (req, res, actor) => {
    res.json(await this.transactions.detail(actor, idOf(req)));
  });

  create = handle(async (req, res, actor) => {
    const input = validateFinanceTransactionInput(req.body);
    const files = validateFinanceTransactionFiles(req.files, true);
    res.status(201).json(await this.transactions.create(actor, input, files));
  });

  /** Lampiran boleh tidak dikirim saat ubah; lampiran lama tetap dipakai. */
  update = handle(async (req, res, actor) => {
    const input = validateFinanceTransactionInput(req.body);
    const files = validateFinanceTransactionFiles(req.files, false);
    res.json(await this.transactions.update(actor, idOf(req), input, files));
  });

  remove = handle(async (req, res, actor) => {
    res.json(await this.transactions.remove(actor, idOf(req)));
  });

  confirm = handle(async (req, res, actor) => {
    res.json(await this.transactions.confirm(actor, idOf(req)));
  });

  reject = handle(async (req, res, actor) => {
    res.json(await this.transactions.reject(actor, idOf(req), validateFinanceTransactionReject(req.body)));
  });
}
