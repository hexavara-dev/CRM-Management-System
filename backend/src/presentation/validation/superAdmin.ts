import { parsePagination, parseSearch, validateBody, type FieldRule } from '../../infrastructure/utils/RequestValidation.js';
import {
  COMPANY_ROLES,
  type CompanyRole,
  type CompanyUserInput,
  type CompanyProfileInput,
  type CompanyUpdate,
  type CompanyUserUpdate,
  type UserListFilter,
} from '../../usecases/admin/SuperAdminUseCase.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID = /^[0-9a-f-]{36}$/i;

/** Kategori bisnis Super Admin. `partial` untuk update (body kosong ditolak). */
export function validateBusinessCategory(input: unknown, options: { partial?: boolean } = {}) {
  const body = validateBody(
    input,
    {
      name: { type: 'string', min: 1, max: 100, required: !options.partial },
      description: { type: 'string', max: 255, nullable: true, allowEmpty: true },
    },
    { partial: options.partial ?? false },
  );
  const name = body.name !== undefined ? String(body.name).trim() : undefined;
  if (name !== undefined && !name) throw new Error('name is required');
  const description = body.description === undefined ? undefined : body.description === null ? null : String(body.description).trim() || null;
  return { ...(name !== undefined ? { name } : {}), ...(description !== undefined ? { description } : {}) };
}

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

const profileRules: Record<string, FieldRule> = {
  email: { type: 'string', max: 255, nullable: true, allowEmpty: true },
  phone: { type: 'string', max: 30, nullable: true, allowEmpty: true },
  address: { type: 'string', max: 255, nullable: true, allowEmpty: true },
};

/** Informasi dasar company; string kosong berarti dikosongkan. */
function companyProfile(body: Record<string, unknown>): CompanyProfileInput {
  const text = (value: unknown) => (value === null || value === undefined ? null : String(value).trim() || null);
  const profile: CompanyProfileInput = {};
  if (body.email !== undefined) {
    const value = text(body.email);
    if (value && !EMAIL.test(value)) throw new Error('A valid company email is required');
    profile.email = value;
  }
  if (body.phone !== undefined) {
    const value = text(body.phone);
    if (value && !/^[0-9+()\-\s]{6,30}$/.test(value)) throw new Error('Invalid phone: hanya angka, spasi, +, -, dan tanda kurung');
    profile.phone = value;
  }
  if (body.address !== undefined) profile.address = text(body.address);
  return profile;
}

export function validateCompanyUpdate(input: unknown): CompanyUpdate {
  const body = validateBody(input, { name, isActive, ...profileRules }, { partial: true });
  return {
    ...(body.name !== undefined ? { name: String(body.name).trim() } : {}),
    ...(body.isActive !== undefined ? { isActive: body.isActive as boolean } : {}),
    ...companyProfile(body),
  };
}

export function validateCompanyCreate(input: unknown) {
  const body = validateBody(input, {
    name: { ...name, required: true },
    adminName: { ...name, required: true },
    adminEmail: { ...email, required: true },
    adminPassword: { ...password, required: true },
    businessCategoryId: { type: 'string', max: 36, nullable: true, allowEmpty: true },
    ...profileRules,
  });
  const businessCategoryId = body.businessCategoryId ? String(body.businessCategoryId) : null;
  if (businessCategoryId && !UUID.test(businessCategoryId)) throw new Error('Invalid businessCategoryId');
  return {
    businessCategoryId,
    profile: companyProfile(body),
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
