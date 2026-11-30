import { parsePagination, parseSearch, validateBody, type FieldRule } from '../../infrastructure/utils/RequestValidation.js';
import {
  COMPANY_ROLES,
  type CompanyRole,
  type CompanyUserInput,
  type CompanyUserUpdate,
  type UserListFilter,
} from '../../usecases/admin/SuperAdminUseCase.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const name: FieldRule = { type: 'string', min: 1, max: 150 };
const email: FieldRule = { type: 'string', min: 3, max: 255 };
// Sama dengan aturan password pendaftaran.
const password: FieldRule = { type: 'string', min: 8, max: 128, allowEmpty: true };
const role: FieldRule = { type: 'string', values: COMPANY_ROLES };
const isActive: FieldRule = { type: 'boolean' };

function cleanEmail(value: unknown) {
  const result = String(value).trim();
  if (!EMAIL.test(result)) throw new Error('A valid email is required');
  return result;
}

/** Query daftar user lintas company: pagination, pencarian, dan filter company/role/status. */
export function validateUserListQuery(query: Record<string, unknown>): UserListFilter {
  const { page, limit } = parsePagination(query, 10);
  const pick = (field: string, values?: readonly string[]) => {
    const value = query[field];
    if (value === undefined || value === '') return undefined;
    if (typeof value !== 'string') throw new Error(`${field} must be a string`);
    if (values && !values.includes(value)) throw new Error(`${field} must be one of: ${values.join(', ')}`);
    return value;
  };
  const companyId = pick('companyId');
  if (companyId && !/^[0-9a-f-]{36}$/i.test(companyId)) throw new Error('Invalid companyId');
  return {
    page,
    limit,
    search: parseSearch(query),
    companyId,
    role: pick('role', COMPANY_ROLES) as CompanyRole | undefined,
    status: pick('status', ['active', 'inactive']) as UserListFilter['status'],
  };
}

export function validateCompanyCreate(input: unknown) {
  const body = validateBody(input, {
    name: { ...name, required: true },
    adminName: { ...name, required: true },
    adminEmail: { ...email, required: true },
    adminPassword: { ...password, required: true },
  });
  return {
    name: String(body.name).trim(),
    admin: { name: String(body.adminName).trim(), email: cleanEmail(body.adminEmail), password: String(body.adminPassword) },
  };
}

export function validateCompanyUserCreate(input: unknown): CompanyUserInput {
  const body = validateBody(input, {
    name: { ...name, required: true },
    email: { ...email, required: true },
    password: { ...password, required: true },
    role: { ...role, required: true },
    isActive,
  });
  return {
    name: String(body.name).trim(),
    email: cleanEmail(body.email),
    password: String(body.password),
    role: body.role as CompanyRole,
    ...(body.isActive !== undefined ? { isActive: body.isActive as boolean } : {}),
  };
}

export function validateCompanyUserUpdate(input: unknown): CompanyUserUpdate {
  // partial: body kosong ditolak validateBody.
  const body = validateBody(input, { name, role, password, isActive }, { partial: true });
  return {
    ...(body.name !== undefined ? { name: String(body.name).trim() } : {}),
    ...(body.role !== undefined ? { role: body.role as CompanyRole } : {}),
    ...(body.password !== undefined ? { password: String(body.password) } : {}),
    ...(body.isActive !== undefined ? { isActive: body.isActive as boolean } : {}),
  };
}
