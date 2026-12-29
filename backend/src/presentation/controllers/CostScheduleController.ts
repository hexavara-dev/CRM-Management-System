import type { Request, Response } from 'express';
import { respondWithError } from '../../infrastructure/utils/HttpErrorMapper.js';
import type { CostScheduleUseCase } from '../../usecases/cost/CostScheduleUseCase.js';
import type { CostWbsActor } from '../../usecases/cost/CostWbsUseCase.js';
import { hasPermission } from '../middlewares/AuthMiddleware.js';
import { validateCostSchedule } from '../validation/costSchedule.js';

type AuthedRequest = Request & { user?: { tenantId?: string; userId?: string; role?: string } };

/** Konteks dari JWT; hak lihat semua proyek dan hak ubah jadwal dihitung dari permission di server. */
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

/** Endpoint /api/cost/projects/:id/schedule — jadwal pekerjaan WBS per minggu. */
export class CostScheduleController {
  constructor(private schedule: CostScheduleUseCase) {}

  overview = handle(async (_req, res, actor, projectId) => {
    res.json(await this.schedule.overview(actor, projectId));
  });

  save = handle(async (req, res, actor, projectId) => {
    res.json(await this.schedule.save(actor, projectId, validateCostSchedule(req.body)));
  });
}
