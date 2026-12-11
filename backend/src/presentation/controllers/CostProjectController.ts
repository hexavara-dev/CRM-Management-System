import type { Request, Response } from 'express';
import { respondWithError } from '../../infrastructure/utils/HttpErrorMapper.js';
import type { CostProjectActor, CostProjectUseCase } from '../../usecases/cost/CostProjectUseCase.js';
import { hasPermission } from '../middlewares/AuthMiddleware.js';
import {
  readProjectBody,
  validateCostProjectImage,
  validateCostProjectInput,
  validateCostProjectQuery,
  validateCostProjectSetup,
  validateIdList,
} from '../validation/costProject.js';

type AuthedRequest = Request & { user?: { tenantId?: string; userId?: string; role?: string } };

/** Konteks dari JWT; `canManage` dihitung dari permission cost.projects.manage, bukan dari browser. */
async function actorOf(req: AuthedRequest): Promise<CostProjectActor> {
  const { tenantId, userId, role } = req.user ?? {};
  if (!tenantId || !userId || !role) throw new Error('Tenant context missing');
  return { tenantId, userId, canManage: await hasPermission({ role, userId, tenantId }, 'cost.projects.manage') };
}

async function canManagePlanning(req: AuthedRequest) {
  const { tenantId, userId, role } = req.user ?? {};
  if (!tenantId || !userId || !role) return false;
  return hasPermission({ role, userId, tenantId }, 'cost.planning.manage');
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

  /** Multipart: field `data` (JSON proyek + termins + categoryIds) dan file opsional `image`. */
  create = handle(async (req, res, actor) => {
    const { project, termins, categoryIds } = validateCostProjectSetup(readProjectBody(req.body));
    const image = validateCostProjectImage(req.file);
    const canPlan = termins.length > 0 && (await canManagePlanning(req));
    res.status(201).json(await this.projects.create(actor, project, { termins, categoryIds, canPlan }, image));
  });

  /** Multipart: field `data` (JSON proyek, `removeImage` opsional) dan file opsional `image`. */
  update = handle(async (req, res, actor) => {
    const { removeImage, ...body } = (readProjectBody(req.body) ?? {}) as Record<string, unknown>;
    if (removeImage !== undefined && typeof removeImage !== 'boolean') throw new Error('removeImage must be a boolean');
    const image = validateCostProjectImage(req.file);
    // Hanya mengganti/menghapus foto boleh tanpa field proyek lain.
    const onlyImage = Object.keys(body).length === 0 && (image !== undefined || removeImage === true);
    const input = onlyImage ? {} : validateCostProjectInput(body, true);
    res.json(await this.projects.update(actor, String(req.params.id), input, image, removeImage === true));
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
