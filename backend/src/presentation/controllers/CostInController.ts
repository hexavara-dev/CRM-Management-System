import type { Request, Response } from 'express';
import { respondWithError } from '../../infrastructure/utils/HttpErrorMapper.js';
import type { CostInActor, CostInUseCase } from '../../usecases/cost/CostInUseCase.js';
import { hasPermission } from '../middlewares/AuthMiddleware.js';
import { validateCostInInput, validateCostInProof, validateOptionalCostInProof } from '../validation/costIn.js';

type AuthedRequest = Request & { user?: { tenantId?: string; userId?: string; role?: string } };

/** Konteks dari JWT; hak lihat semua proyek dan hak catat pemasukan dihitung dari permission di server. */
async function actorOf(req: AuthedRequest): Promise<CostInActor> {
  const { tenantId, userId, role } = req.user ?? {};
  if (!tenantId || !userId || !role) throw new Error('Tenant context missing');
  const user = { role, userId, tenantId };
  const [seeAll, canCreate] = await Promise.all([hasPermission(user, 'cost.projects.manage'), hasPermission(user, 'cost.in.create')]);
  return { tenantId, userId, seeAll, canCreate };
}

function handle(fn: (req: AuthedRequest, res: Response, actor: CostInActor, projectId: string) => Promise<void>) {
  return async (req: Request, res: Response) => {
    try {
      await fn(req as AuthedRequest, res, await actorOf(req as AuthedRequest), String(req.params.id));
    } catch (error) {
      respondWithError(res, error);
    }
  };
}

/** Endpoint /api/cost/projects/:id/cost-in — pemasukan proyek dan status pembayaran termin. */
export class CostInController {
  constructor(private costIns: CostInUseCase) {}

  overview = handle(async (_req, res, actor, projectId) => {
    res.json(await this.costIns.overview(actor, projectId));
  });

  create = handle(async (req, res, actor, projectId) => {
    const input = validateCostInInput(req.body);
    const proof = validateCostInProof(req.file);
    res.status(201).json(await this.costIns.create(actor, projectId, input, proof));
  });

  /** Bukti boleh tidak dikirim saat ubah; file lama tetap dipakai. */
  update = handle(async (req, res, actor, projectId) => {
    const input = validateCostInInput(req.body);
    const proof = validateOptionalCostInProof(req.file);
    res.json(await this.costIns.update(actor, projectId, String(req.params.costInId), input, proof));
  });

  remove = handle(async (req, res, actor, projectId) => {
    res.json(await this.costIns.remove(actor, projectId, String(req.params.costInId)));
  });
}
