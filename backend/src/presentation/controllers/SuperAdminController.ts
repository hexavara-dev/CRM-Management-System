import type { Request, Response } from 'express';
import { respondWithError } from '../../infrastructure/utils/HttpErrorMapper.js';
import type { SuperAdminUseCase } from '../../usecases/admin/SuperAdminUseCase.js';
import { validateCompanyCreate, validateCompanyUpdate, validateCompanyUserCreate, validateCompanyUserUpdate, validateUserListQuery } from '../validation/superAdmin.js';

function handle(fn: (req: Request, res: Response) => Promise<void>) {
  return async (req: Request, res: Response) => {
    try {
      await fn(req, res);
    } catch (error) {
      respondWithError(res, error);
    }
  };
}

/** Endpoint /api/admin; route memasang requireRole('super_admin'). */
export class SuperAdminController {
  constructor(private admin: SuperAdminUseCase) {}

  listCompanies = handle(async (_req, res) => {
    res.json({ data: await this.admin.listCompanies() });
  });

  listUsers = handle(async (req, res) => {
    res.json(await this.admin.listUsers(validateUserListQuery(req.query as Record<string, unknown>)));
  });

  getCompany = handle(async (req, res) => {
    res.json(await this.admin.getCompany(String(req.params.companyId)));
  });

  createCompany = handle(async (req, res) => {
    const { name, admin, profile, businessCategoryId } = validateCompanyCreate(req.body);
    res.status(201).json(await this.admin.createCompany(name, admin, profile, businessCategoryId));
  });

  updateCompany = handle(async (req, res) => {
    res.json(await this.admin.updateCompany(String(req.params.companyId), validateCompanyUpdate(req.body)));
  });

  setCompanyLogo = handle(async (req, res) => {
    res.json(await this.admin.setCompanyLogo(String(req.params.companyId), req.file));
  });

  removeCompanyLogo = handle(async (req, res) => {
    res.json(await this.admin.removeCompanyLogo(String(req.params.companyId)));
  });

  createUser = handle(async (req, res) => {
    res.status(201).json(await this.admin.createUser(String(req.params.companyId), validateCompanyUserCreate(req.body)));
  });

  updateUser = handle(async (req, res) => {
    res.json(await this.admin.updateUser(String(req.params.companyId), String(req.params.userId), validateCompanyUserUpdate(req.body)));
  });

  deleteUser = handle(async (req, res) => {
    res.json(await this.admin.deleteUser(String(req.params.companyId), String(req.params.userId)));
  });
}
