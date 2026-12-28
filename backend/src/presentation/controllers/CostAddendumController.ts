import type { Request, Response } from 'express';
import { respondWithError } from '../../infrastructure/utils/HttpErrorMapper.js';
import type { CostAddendumUseCase } from '../../usecases/cost/CostAddendumUseCase.js';
import type { CostWbsActor } from '../../usecases/cost/CostWbsUseCase.js';
import { hasPermission } from '../middlewares/AuthMiddleware.js';
import { validateCostAddendumDocument, validateCostAddendumInput } from '../validation/costAddendum.js';

type AuthedRequest = Request & { user?: { tenantId?: string; userId?: string; role?: string } };

/** Konteks dari JWT; hak lihat semua proyek dan hak ubah perencanaan dihitung dari permission di server. */
async function actorOf(req: AuthedRequest): Promise<CostWbsActor> {
  const { tenantId, userId, role } = req.user ?? {};
  if (!tenantId || !userId || !role) throw new Error('Tenant context missing');
  const user = { role, userId, tenantId };
  const [seeAll, canManage] = await Promise.all([hasPermission(user, 'cost.projects.manage'), hasPermission(user, 'cost.planning.manage')]);
  return { tenantId, userId, seeAll, canManage };
}

function handle(fn: (req: AuthedRequest, res: Response, actor: CostWbsActor, projectId: string) => Promise<void>) {
  return async (req: Request, res: Response) => {
    try {
      await fn(req as AuthedRequest, res, await actorOf(req as AuthedRequest), String(req.params.id));
    } catch (error) {
      respondWithError(res, error);
    }
  };
}

/** Endpoint /api/cost/projects/:id/addendums — adendum kontrak beserta dokumennya. */
export class CostAddendumController {
  constructor(private addendums: CostAddendumUseCase) {}

  list = handle(async (_req, res, actor, projectId) => {
    res.json(await this.addendums.list(actor, projectId));
  });

  create = handle(async (req, res, actor, projectId) => {
    const { removeDocument: _ignored, ...input } = validateCostAddendumInput(req.body);
    res.status(201).json(await this.addendums.create(actor, projectId, input, validateCostAddendumDocument(req.file)));
  });

  update = handle(async (req, res, actor, projectId) => {
    const { removeDocument, ...input } = validateCostAddendumInput(req.body);
    res.json(await this.addendums.update(actor, projectId, String(req.params.addendumId), input, validateCostAddendumDocument(req.file), removeDocument));
  });

  remove = handle(async (req, res, actor, projectId) => {
    res.json(await this.addendums.remove(actor, projectId, String(req.params.addendumId)));
  });
}
