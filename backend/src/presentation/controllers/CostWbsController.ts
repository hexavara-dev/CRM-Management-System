import type { Request, Response } from 'express';
import { respondWithError } from '../../infrastructure/utils/HttpErrorMapper.js';
import type { CostWbsActor, CostWbsUseCase } from '../../usecases/cost/CostWbsUseCase.js';
import { hasPermission } from '../middlewares/AuthMiddleware.js';
import { validateCostWbsInput, validateCostWbsUpdate, validateWbsMove, validateWbsPlace, validateWbsReparent } from '../validation/costWbs.js';

type AuthedRequest = Request & { user?: { tenantId?: string; userId?: string; role?: string } };

/** Konteks dari JWT; hak lihat semua proyek dan hak ubah WBS dihitung dari permission di server. */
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

/** Endpoint /api/cost/projects/:id/wbs — WBS dan RAB proyek konstruksi. */
export class CostWbsController {
  constructor(private wbs: CostWbsUseCase) {}

  tree = handle(async (_req, res, actor, projectId) => {
    res.json(await this.wbs.tree(actor, projectId, { stats: true }));
  });

  create = handle(async (req, res, actor, projectId) => {
    res.status(201).json(await this.wbs.create(actor, projectId, validateCostWbsInput(req.body)));
  });

  update = handle(async (req, res, actor, projectId) => {
    res.json(await this.wbs.update(actor, projectId, String(req.params.itemId), validateCostWbsUpdate(req.body)));
  });

  remove = handle(async (req, res, actor, projectId) => {
    res.json(await this.wbs.remove(actor, projectId, String(req.params.itemId)));
  });

  reparent = handle(async (req, res, actor, projectId) => {
    res.json(await this.wbs.reparent(actor, projectId, String(req.params.itemId), validateWbsReparent(req.body)));
  });

  place = handle(async (req, res, actor, projectId) => {
    const { parentId, index } = validateWbsPlace(req.body);
    res.json(await this.wbs.place(actor, projectId, String(req.params.itemId), parentId, index));
  });

  move = handle(async (req, res, actor, projectId) => {
    res.json(await this.wbs.move(actor, projectId, String(req.params.itemId), validateWbsMove(req.body)));
  });
}
