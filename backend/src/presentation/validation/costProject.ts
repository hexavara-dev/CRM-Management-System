import type { CostProjectStatus } from '@prisma/client';
import { parsePagination, parseSearch, validateBody, type FieldRule } from '../../infrastructure/utils/RequestValidation.js';
import type { CostProjectFilters, CostProjectInput } from '../../usecases/cost/CostProjectUseCase.js';

export const COST_PROJECT_STATUSES: readonly CostProjectStatus[] = ['ONGOING', 'FINISH', 'CLOSED', 'MAINTENANCE', 'CANCELED', 'HOLD'];
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_IDS = 200;

const optionalText = (max: number): FieldRule => ({ type: 'string', max, nullable: true, allowEmpty: true });

const RULES: Record<string, FieldRule> = {
  name: { type: 'string', min: 1, max: 150, required: true },
  description: optionalText(5000),
  location: optionalText(255),
  budget: { type: 'number', min: 0, max: 999_999_999_999_999 },
  startDate: { type: 'string', required: true },
  endDate: { type: 'string', required: true },
  status: { type: 'string', values: COST_PROJECT_STATUSES },
  isTerminByProgress: { type: 'boolean' },
};

/** Tanggal proyek tanpa jam (YYYY-MM-DD), disimpan sebagai tengah malam UTC. */
function parseDateOnly(field: string, value: string) {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!DATE_ONLY.test(value) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new Error(`Invalid ${field}: gunakan format YYYY-MM-DD`);
  }
  return date;
}

/** Body tambah/ubah proyek. Teks opsional yang kosong disimpan sebagai null. */
export function validateCostProjectInput(input: unknown, partial = false): CostProjectInput {
  const body = validateBody(input, RULES, { partial });
  const result: Record<string, unknown> = {};
  for (const [field, value] of Object.entries(body)) {
    if (field === 'startDate' || field === 'endDate') {
      result[field] = parseDateOnly(field, String(value).trim());
    } else if (typeof value === 'string') {
      const trimmed = value.trim();
      if (field === 'name' && !trimmed) throw new Error('name cannot be empty');
      result[field] = trimmed || (field === 'name' || field === 'status' ? trimmed : null);
    } else {
      result[field] = value;
    }
  }
  return result as CostProjectInput;
}

export function validateCostProjectQuery(query: Record<string, unknown>): CostProjectFilters {
  const { page, limit } = parsePagination(query, 10);
  const filters: CostProjectFilters = { page, limit, search: parseSearch(query) };
  if (query.status !== undefined && query.status !== '') {
    if (!COST_PROJECT_STATUSES.includes(query.status as CostProjectStatus)) {
      throw new Error(`status must be one of: ${COST_PROJECT_STATUSES.join(', ')}`);
    }
    filters.status = query.status as CostProjectStatus;
  }
  return filters;
}

/** Body `{ [field]: string[] }` untuk mengganti anggota atau kategori CBS proyek. */
export function validateIdList(input: unknown, field: 'userIds' | 'categoryIds'): string[] {
  const body = validateBody(input, { [field]: { type: 'array', required: true } });
  const ids = body[field] as unknown[];
  if (ids.length > MAX_IDS) throw new Error(`${field} must contain at most ${MAX_IDS} items`);
  if (!ids.every((id) => typeof id === 'string' && id.length > 0 && id.length <= 36)) {
    throw new Error(`Invalid ${field}: setiap item harus berupa id`);
  }
  return ids as string[];
}
