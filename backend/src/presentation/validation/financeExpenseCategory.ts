import { parsePagination, parseSearch, validateBody, type FieldRule } from '../../infrastructure/utils/RequestValidation.js';
import type { FinanceExpenseCategoryFilters, FinanceExpenseCategoryInput } from '../../usecases/finance/FinanceExpenseCategoryUseCase.js';

const CODE = /^[A-Za-z0-9._-]+$/;
const RULES: Record<string, FieldRule> = {
  code: { type: 'string', min: 1, max: 30, required: true },
  name: { type: 'string', min: 1, max: 150, required: true },
  description: { type: 'string', max: 500, nullable: true, allowEmpty: true },
  isActive: { type: 'boolean' },
};

/** Body tambah/ubah kategori pengeluaran. Teks dirapikan; deskripsi kosong disimpan sebagai null. */
export function validateFinanceExpenseCategoryInput(input: unknown, partial = false): FinanceExpenseCategoryInput {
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
  return result as FinanceExpenseCategoryInput;
}

export function validateFinanceExpenseCategoryQuery(query: Record<string, unknown>): FinanceExpenseCategoryFilters {
  const { page, limit } = parsePagination(query, 10);
  const filters: FinanceExpenseCategoryFilters = { page, limit, search: parseSearch(query) };
  if (query.isActive !== undefined && query.isActive !== '') {
    if (query.isActive !== 'true' && query.isActive !== 'false') throw new Error('isActive must be true or false');
    filters.isActive = query.isActive === 'true';
  }
  return filters;
}
