import type { Request, Response } from 'express';
import { respondWithError } from '../../infrastructure/utils/HttpErrorMapper.js';
import { parsePagination } from '../../infrastructure/utils/RequestValidation.js';
import type { LeadArchiveCategoryUseCase } from '../../usecases/crm/LeadArchiveCategoryUseCase.js';
import {
  parseLeadArchiveCategoryFilters,
  validateLeadArchiveCategoryCreate,
  validateLeadArchiveCategoryReorder,
  validateLeadArchiveCategoryUpdate,
} from '../validation/crm/leadArchiveCategory.js';

type Handler = (req: Request, res: Response, tenantId: string) => Promise<unknown>;

function tenantOf(req: Request): string {
  const tenantId = (req as Request & { user?: { tenantId?: string } }).user?.tenantId;
  if (!tenantId) throw new Error('Tenant context missing');
  return tenantId;
}

function handle(fn: Handler) {
  return async (req: Request, res: Response) => {
    try {
      await fn(req, res, tenantOf(req));
    } catch (error) {
      respondWithError(res, error);
    }
  };
}

const id = (req: Request) => String(req.params.id);

export class LeadArchiveCategoryController {
  constructor(private categories: LeadArchiveCategoryUseCase) {}

  list = handle(async (req, res, tenantId) => {
    const query = req.query as Record<string, unknown>;
    const { page, limit } = parsePagination(query);
    res.json(await this.categories.list(tenantId, { page, limit, ...parseLeadArchiveCategoryFilters(query) }));
  });

  create = handle(async (req, res, tenantId) => {
    res.status(201).json(await this.categories.create(tenantId, validateLeadArchiveCategoryCreate(req.body)));
  });

  update = handle(async (req, res, tenantId) => {
    res.json(await this.categories.update(id(req), tenantId, validateLeadArchiveCategoryUpdate(req.body)));
  });

  reorder = handle(async (req, res, tenantId) => {
    res.json(await this.categories.reorder(tenantId, validateLeadArchiveCategoryReorder(req.body)));
  });

  remove = handle(async (req, res, tenantId) => {
    await this.categories.remove(id(req), tenantId);
    res.status(204).end();
  });
}
