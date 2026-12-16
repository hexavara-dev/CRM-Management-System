import type { Request, Response } from 'express';
import { respondWithError } from '../../infrastructure/utils/HttpErrorMapper.js';
import type { BusinessCategoryUseCase } from '../../usecases/admin/BusinessCategoryUseCase.js';
import { validateBusinessCategory } from '../validation/superAdmin.js';

function handle(fn: (req: Request, res: Response) => Promise<void>) {
  return async (req: Request, res: Response) => {
    try {
      await fn(req, res);
    } catch (error) {
      respondWithError(res, error);
    }
  };
}

const id = (req: Request) => {
  const value = String(req.params.id);
  if (!/^[0-9a-f-]{36}$/i.test(value)) throw new Error('Invalid id');
  return value;
};

/** Endpoint /api/admin/business-categories; route memasang guard super admin. */
export class BusinessCategoryController {
  constructor(private categories: BusinessCategoryUseCase) {}

  list = handle(async (_req, res) => {
    res.json({ data: await this.categories.list() });
  });

  create = handle(async (req, res) => {
    const input = validateBusinessCategory(req.body);
    res.status(201).json(await this.categories.create({ name: input.name!, description: input.description ?? null }));
  });

  update = handle(async (req, res) => {
    res.json(await this.categories.update(id(req), validateBusinessCategory(req.body, { partial: true })));
  });

  remove = handle(async (req, res) => {
    res.json(await this.categories.remove(id(req)));
  });
}
