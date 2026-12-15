import type { Request, Response } from 'express';
import { respondWithError } from '../../infrastructure/utils/HttpErrorMapper.js';
import type { CostTerminUseCase } from '../../usecases/cost/CostTerminUseCase.js';
import type { CostWbsActor } from '../../usecases/cost/CostWbsUseCase.js';
import { hasPermission } from '../middlewares/AuthMiddleware.js';
import { validateCostTerminInput, validateCostTerminUpdate, validateTerminAllocations } from '../validation/costTermin.js';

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

/** Endpoint /api/cost/projects/:id/termins — termin, adendum, dan alokasi volume pekerjaan. */
export class CostTerminController {
  constructor(private termins: CostTerminUseCase) {}

  overview = handle(async (_req, res, actor, projectId) => {
    res.json(await this.termins.overview(actor, projectId));
  });

  create = handle(async (req, res, actor, projectId) => {
    res.status(201).json(await this.termins.create(actor, projectId, validateCostTerminInput(req.body)));
  });

  update = handle(async (req, res, actor, projectId) => {
    res.json(await this.termins.update(actor, projectId, String(req.params.terminId), validateCostTerminUpdate(req.body)));
  });

  remove = handle(async (req, res, actor, projectId) => {
    res.json(await this.termins.remove(actor, projectId, String(req.params.terminId)));
  });

  setAllocations = handle(async (req, res, actor, projectId) => {
    res.json(await this.termins.setAllocations(actor, projectId, String(req.params.terminId), validateTerminAllocations(req.body)));
  });
}
