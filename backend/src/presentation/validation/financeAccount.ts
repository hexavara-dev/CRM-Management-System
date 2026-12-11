import type { FinanceAccountType } from '@prisma/client';
import { parsePagination, parseSearch, validateBody, type FieldRule } from '../../infrastructure/utils/RequestValidation.js';
import type { FinanceAccountFilters, FinanceAccountInput } from '../../usecases/finance/FinanceAccountUseCase.js';

export const FINANCE_ACCOUNT_TYPES: readonly FinanceAccountType[] = ['KAS', 'BANK'];
const MAX_MONEY = 999_999_999_999_999;
const CODE = /^[A-Za-z0-9._-]+$/;
const ACCOUNT_NUMBER = /^[0-9 .-]+$/;

const RULES: Record<string, FieldRule> = {
  code: { type: 'string', min: 1, max: 30, required: true },
  name: { type: 'string', min: 1, max: 150, required: true },
  type: { type: 'string', values: FINANCE_ACCOUNT_TYPES, required: true },
  accountNumber: { type: 'string', max: 50, nullable: true, allowEmpty: true },
  ownerName: { type: 'string', min: 1, max: 150, required: true },
  openingBalance: { type: 'number', min: 0, max: MAX_MONEY },
  projectId: { type: 'string', max: 36, nullable: true, allowEmpty: true },
  isActive: { type: 'boolean' },
};

/** Body tambah/ubah rekening. Teks dirapikan; teks opsional yang kosong disimpan sebagai null. */
export function validateFinanceAccountInput(input: unknown, partial = false): FinanceAccountInput {
  const body = validateBody(input, RULES, { partial }) as Record<string, unknown>;
  const result: Record<string, unknown> = {};
  for (const [field, value] of Object.entries(body)) {
    if (typeof value !== 'string') {
      result[field] = value;
      continue;
    }
    const trimmed = value.trim();
    if (RULES[field]?.required && !trimmed) throw new Error(`${field} cannot be empty`);
    result[field] = trimmed || (RULES[field]?.required ? trimmed : null);
  }
  if (typeof result.code === 'string' && !CODE.test(result.code)) throw new Error('Invalid code: hanya huruf, angka, titik, strip, dan garis bawah');
  if (typeof result.accountNumber === 'string' && !ACCOUNT_NUMBER.test(result.accountNumber)) {
    throw new Error('Invalid accountNumber: hanya angka, spasi, titik, dan strip');
  }
  if (typeof result.openingBalance === 'number' && !Number.isInteger(Math.round(result.openingBalance * 100 * 1e6) / 1e6)) {
    throw new Error('Invalid openingBalance: maksimal 2 angka di belakang koma');
  }
  return result as FinanceAccountInput;
}

export function validateFinanceAccountQuery(query: Record<string, unknown>): FinanceAccountFilters {
  const { page, limit } = parsePagination(query, 10);
  const filters: FinanceAccountFilters = { page, limit, search: parseSearch(query) };
  if (query.isActive !== undefined && query.isActive !== '') {
    if (query.isActive !== 'true' && query.isActive !== 'false') throw new Error('isActive must be true or false');
    filters.isActive = query.isActive === 'true';
  }
  if (query.type !== undefined && query.type !== '') {
    if (!FINANCE_ACCOUNT_TYPES.includes(query.type as FinanceAccountType)) throw new Error(`type must be one of: ${FINANCE_ACCOUNT_TYPES.join(', ')}`);
    filters.type = query.type as FinanceAccountType;
  }
  if (typeof query.projectId === 'string' && query.projectId) {
    if (query.projectId.length > 36) throw new Error('Invalid projectId');
    filters.projectId = query.projectId;
  }
  return filters;
}
