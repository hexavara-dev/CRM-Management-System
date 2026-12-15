import type { Request, Response } from 'express';
import { respondWithError } from '../../infrastructure/utils/HttpErrorMapper.js';
import type { RoleManagementUseCase } from '../../usecases/role-management/RoleManagementUseCase.js';

function companyId(req: Request) {
  // Rute Super Admin membawa companyId di URL (sudah divalidasi requireManagedCompany); selain itu company aktif.
  const value = req.params.companyId ?? (req as any).user?.tenantId;
  if (typeof value !== 'string') throw new Error('Tenant context missing');
  return value;
}


function roleInput(body: any) {
  if (typeof body?.name !== 'string' || !body.name.trim()) throw new Error('Nama role wajib diisi');
  if (!Array.isArray(body?.permissionIds) || body.permissionIds.some((item: unknown) => typeof item !== 'string')) throw new Error('permissionIds must be an array of strings');
  return { name: body.name, description: body.description == null ? null : String(body.description), permissionIds: [...new Set(body.permissionIds as string[])] };
}

export class RoleManagementController {
  constructor(private roles: RoleManagementUseCase) {}

  listPermissions = async (_req: Request, res: Response) => {
    try { res.json({ data: await this.roles.listPermissions() }); } catch (error) { respondWithError(res, error); }
  };

  listRoles = async (req: Request, res: Response) => {
    try { res.json({ data: await this.roles.listRoles(companyId(req)) }); } catch (error) { respondWithError(res, error); }
  };

  createRole = async (req: Request, res: Response) => {
    try { res.status(201).json(await this.roles.createRole(companyId(req), roleInput(req.body))); } catch (error) { respondWithError(res, error); }
  };

  updateRole = async (req: Request, res: Response) => {
    try { res.json(await this.roles.updateRole(companyId(req), String(req.params.roleId), roleInput(req.body))); } catch (error) { respondWithError(res, error); }
  };

  deleteRole = async (req: Request, res: Response) => {
    try { res.json(await this.roles.deleteRole(companyId(req), String(req.params.roleId))); } catch (error) { respondWithError(res, error); }
  };
}
