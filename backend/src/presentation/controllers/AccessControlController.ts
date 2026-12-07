import type { Request, Response } from 'express';
import { respondWithError } from '../../infrastructure/utils/HttpErrorMapper.js';
import type { AccessControlUseCase } from '../../usecases/access-control/AccessControlUseCase.js';

function companyId(req: Request) {
  const value = (req as any).user?.tenantId;
  if (typeof value !== 'string') throw new Error('Tenant context missing');
  return value;
}

function permissionIds(input: unknown) {
  if (!Array.isArray(input) || input.some((value) => typeof value !== 'string')) {
    throw new Error('permissionIds must be an array of strings');
  }
  return [...new Set(input)];
}

export class AccessControlController {
  constructor(private accessControl: AccessControlUseCase) {}

  listUsers = async (req: Request, res: Response) => {
    try {
      res.json({ data: await this.accessControl.listUsers(companyId(req)) });
    } catch (error) {
      respondWithError(res, error);
    }
  };

  getUserAccess = async (req: Request, res: Response) => {
    try {
      res.json(await this.accessControl.getUserAccess(companyId(req), String(req.params.userId)));
    } catch (error) {
      respondWithError(res, error);
    }
  };

  updateUserAccess = async (req: Request, res: Response) => {
    try {
      res.json(await this.accessControl.updateUserAccess(companyId(req), String(req.params.userId), permissionIds(req.body?.permissionIds)));
    } catch (error) {
      respondWithError(res, error);
    }
  };
}
