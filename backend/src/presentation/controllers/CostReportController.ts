import type { Request, Response } from 'express';
import { respondWithError } from '../../infrastructure/utils/HttpErrorMapper.js';
import type { CostReportActor, CostReportUseCase } from '../../usecases/cost/CostReportUseCase.js';
import { hasPermission } from '../middlewares/AuthMiddleware.js';

type AuthedRequest = Request & { user?: { tenantId?: string; userId?: string; role?: string } };

/** Konteks dari JWT; hak lihat semua proyek dihitung dari permission di server. */
async function actorOf(req: AuthedRequest): Promise<CostReportActor> {
  const { tenantId, userId, role } = req.user ?? {};
  if (!tenantId || !userId || !role) throw new Error('Tenant context missing');
  return { tenantId, userId, seeAll: await hasPermission({ role, userId, tenantId }, 'cost.projects.manage') };
}

function handle(fn: (req: AuthedRequest, res: Response, actor: CostReportActor, projectId: string) => Promise<void>) {
  return async (req: Request, res: Response) => {
    try {
      await fn(req as AuthedRequest, res, await actorOf(req as AuthedRequest), String(req.params.id));
    } catch (error) {
      respondWithError(res, error);
    }
  };
}

/** Endpoint /api/cost/projects/:id/report — RAB vs biaya aktual. */
export class CostReportController {
  constructor(private report: CostReportUseCase) {}

  overview = handle(async (_req, res, actor, projectId) => {
    res.json(await this.report.overview(actor, projectId));
  });

  itemDetail = handle(async (req, res, actor, projectId) => {
    res.json(await this.report.itemDetail(actor, projectId, String(req.params.wbsItemId)));
  });
}
