import { validateBody, type FieldRule } from '../../infrastructure/utils/RequestValidation.js';
import {
  COMPANY_ROLES,
  type CompanyRole,
  type CompanyUserInput,
  type CompanyUserUpdate,
} from '../../usecases/admin/SuperAdminUseCase.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const name: FieldRule = { type: 'string', min: 1, max: 150 };
const email: FieldRule = { type: 'string', min: 3, max: 255 };
// Sama dengan aturan password pendaftaran.
const password: FieldRule = { type: 'string', min: 8, max: 128, allowEmpty: true };
const role: FieldRule = { type: 'string', values: COMPANY_ROLES };

function cleanEmail(value: unknown) {
  const result = String(value).trim();
  if (!EMAIL.test(result)) throw new Error('A valid email is required');
  return result;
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
  });
  return {
    name: String(body.name).trim(),
    email: cleanEmail(body.email),
    password: String(body.password),
    role: body.role as CompanyRole,
  };
}

export function validateCompanyUserUpdate(input: unknown): CompanyUserUpdate {
  // partial: body kosong ditolak validateBody.
  const body = validateBody(input, { name, role, password }, { partial: true });
  return {
    ...(body.name !== undefined ? { name: String(body.name).trim() } : {}),
    ...(body.role !== undefined ? { role: body.role as CompanyRole } : {}),
    ...(body.password !== undefined ? { password: String(body.password) } : {}),
  };
}
