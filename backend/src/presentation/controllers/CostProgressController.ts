import type { Request, Response } from 'express';
import { respondWithError } from '../../infrastructure/utils/HttpErrorMapper.js';
import type { CostProgressActor, CostProgressUseCase } from '../../usecases/cost/CostProgressUseCase.js';
import { hasPermission } from '../middlewares/AuthMiddleware.js';
import { validateCostProgressInput, validateCostProgressPhotos } from '../validation/costProgress.js';

type AuthedRequest = Request & { user?: { tenantId?: string; userId?: string; role?: string } };

/** Konteks dari JWT; hak lihat semua proyek dan hak catat progres dihitung dari permission di server. */
async function actorOf(req: AuthedRequest): Promise<CostProgressActor> {
  const { tenantId, userId, role } = req.user ?? {};
  if (!tenantId || !userId || !role) throw new Error('Tenant context missing');
  const user = { role, userId, tenantId };
  const [seeAll, canCreate] = await Promise.all([hasPermission(user, 'cost.projects.manage'), hasPermission(user, 'cost.progress.create')]);
  return { tenantId, userId, seeAll, canCreate };
}

function handle(fn: (req: AuthedRequest, res: Response, actor: CostProgressActor, projectId: string) => Promise<void>) {
  return async (req: Request, res: Response) => {
    try {
      await fn(req as AuthedRequest, res, await actorOf(req as AuthedRequest), String(req.params.id));
    } catch (error) {
      respondWithError(res, error);
    }
  };
}

/** Endpoint /api/cost/projects/:id/progress — progres, kurva S, dan laporan lapangan. */
export class CostProgressController {
  constructor(private progress: CostProgressUseCase) {}

  overview = handle(async (_req, res, actor, projectId) => {
    res.json(await this.progress.overview(actor, projectId));
  });

  reports = handle(async (_req, res, actor, projectId) => {
    res.json(await this.progress.reports(actor, projectId));
  });

  create = handle(async (req, res, actor, projectId) => {
    const input = validateCostProgressInput(req.body);
    const photos = validateCostProgressPhotos(req.files);
    res.status(201).json(await this.progress.create(actor, projectId, input, photos));
  });

  remove = handle(async (req, res, actor, projectId) => {
    res.json(await this.progress.remove(actor, projectId, String(req.params.reportId)));
  });
}
