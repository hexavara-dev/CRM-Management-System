import type { Request, Response } from 'express';
import { respondWithError } from '../../infrastructure/utils/HttpErrorMapper.js';
import type { CostProjectActor, CostProjectUseCase } from '../../usecases/cost/CostProjectUseCase.js';
import { hasPermission } from '../middlewares/AuthMiddleware.js';
import { validateCostProjectInput, validateCostProjectQuery, validateIdList } from '../validation/costProject.js';

type AuthedRequest = Request & { user?: { tenantId?: string; userId?: string; role?: string } };

/** Konteks dari JWT; `canManage` dihitung dari permission cost.projects.manage, bukan dari browser. */
async function actorOf(req: AuthedRequest): Promise<CostProjectActor> {
  const { tenantId, userId, role } = req.user ?? {};
  if (!tenantId || !userId || !role) throw new Error('Tenant context missing');
  return { tenantId, userId, canManage: await hasPermission({ role, userId, tenantId }, 'cost.projects.manage') };
}

function handle(fn: (req: AuthedRequest, res: Response, actor: CostProjectActor) => Promise<void>) {
  return async (req: Request, res: Response) => {
    try {
      await fn(req as AuthedRequest, res, await actorOf(req as AuthedRequest));
    } catch (error) {
      respondWithError(res, error);
    }
  };
}

/** Endpoint /api/cost/projects — proyek konstruksi, anggota, dan kategori CBS. */
export class CostProjectController {
  constructor(private projects: CostProjectUseCase) {}

  list = handle(async (req, res, actor) => {
    res.json(await this.projects.list(actor, validateCostProjectQuery(req.query as Record<string, unknown>)));
  });

  memberOptions = handle(async (_req, res, actor) => {
    res.json(await this.projects.memberOptions(actor));
  });

  detail = handle(async (req, res, actor) => {
    res.json(await this.projects.detail(actor, String(req.params.id)));
  });

  create = handle(async (req, res, actor) => {
    res.status(201).json(await this.projects.create(actor, validateCostProjectInput(req.body)));
  });

  update = handle(async (req, res, actor) => {
    res.json(await this.projects.update(actor, String(req.params.id), validateCostProjectInput(req.body, true)));
  });

  remove = handle(async (req, res, actor) => {
    res.json(await this.projects.remove(actor, String(req.params.id)));
  });

  setMembers = handle(async (req, res, actor) => {
    res.json(await this.projects.setMembers(actor, String(req.params.id), validateIdList(req.body, 'userIds')));
  });

  setCategories = handle(async (req, res, actor) => {
    res.json(await this.projects.setCategories(actor, String(req.params.id), validateIdList(req.body, 'categoryIds')));
  });
}
