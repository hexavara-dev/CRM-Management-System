import type { Request, Response } from 'express';
import { respondWithError } from '../../infrastructure/utils/HttpErrorMapper.js';
import type { CostMasterUseCase } from '../../usecases/cost/CostMasterUseCase.js';
import { parseCostMasterKind, validateCostMasterInput, validateCostMasterQuery } from '../validation/costMaster.js';

type AuthedRequest = Request & { user?: { tenantId?: string; userId?: string } };

function handle(fn: (req: AuthedRequest, res: Response, tenantId: string) => Promise<void>) {
  return async (req: Request, res: Response) => {
    try {
      const tenantId = (req as AuthedRequest).user?.tenantId;
      if (!tenantId) throw new Error('Tenant context missing');
      await fn(req as AuthedRequest, res, tenantId);
    } catch (error) {
      respondWithError(res, error);
    }
  };
}

/** Endpoint /api/cost/master/:kind — kategori CBS, vendor, dan deskripsi item biaya. */
export class CostMasterController {
  constructor(private masters: CostMasterUseCase) {}

  list = handle(async (req, res, tenantId) => {
    const kind = parseCostMasterKind(req.params.kind);
    res.json(await this.masters.list(kind, tenantId, validateCostMasterQuery(kind, req.query as Record<string, unknown>)));
  });

  create = handle(async (req, res, tenantId) => {
    const kind = parseCostMasterKind(req.params.kind);
    res.status(201).json(await this.masters.create(kind, tenantId, validateCostMasterInput(kind, req.body), req.user?.userId));
  });

  update = handle(async (req, res, tenantId) => {
    const kind = parseCostMasterKind(req.params.kind);
    res.json(await this.masters.update(kind, String(req.params.id), tenantId, validateCostMasterInput(kind, req.body, true)));
  });

  remove = handle(async (req, res, tenantId) => {
    const kind = parseCostMasterKind(req.params.kind);
    res.json(await this.masters.remove(kind, String(req.params.id), tenantId));
  });
}
