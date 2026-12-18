import type { CostBudgetType, CostProjectStatus } from '@prisma/client';
import { parsePagination, parseSearch, validateBody, type FieldRule } from '../../infrastructure/utils/RequestValidation.js';
import type {
  CostProjectFilters,
  CostProjectImage,
  CostProjectInput,
  CostProjectTerminDraft,
} from '../../usecases/cost/CostProjectUseCase.js';

export const COST_PROJECT_STATUSES: readonly CostProjectStatus[] = ['ONGOING', 'FINISH', 'CLOSED', 'MAINTENANCE', 'CANCELED', 'HOLD'];
export const COST_BUDGET_TYPES: readonly CostBudgetType[] = ['RAP', 'RAB'];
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
  budgetType: { type: 'string', values: COST_BUDGET_TYPES },
  marginPercent: { type: 'number', min: 0, max: 99.99 },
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
    if (field === 'marginPercent') {
      const margin = value as number;
      if (Math.round(margin * 100) !== margin * 100) throw new Error('Invalid marginPercent: maksimal 2 angka desimal');
      result[field] = margin;
    } else if (field === 'startDate' || field === 'endDate') {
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

const MAX_TERMINS = 100;
const MAX_MONEY = 999_999_999_999_999;
export const COST_PROJECT_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Request multipart mengirim data proyek sebagai JSON di field `data`; request JSON biasa dibaca apa adanya. */
export function readProjectBody(body: unknown): unknown {
  if (body && typeof body === 'object' && typeof (body as { data?: unknown }).data === 'string') {
    try {
      return JSON.parse((body as { data: string }).data);
    } catch {
      throw new Error('Invalid data: format JSON tidak valid');
    }
  }
  return body;
}

/** Body wizard tambah proyek: data proyek + `termins` + `categoryIds` (keduanya opsional). */
export function validateCostProjectSetup(input: unknown): {
  project: CostProjectInput;
  termins: CostProjectTerminDraft[];
  categoryIds: string[];
} {
  const { termins = [], categoryIds = [], ...rest } = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const project = validateCostProjectInput(rest);
  if (!Array.isArray(termins)) throw new Error('termins must be an array');
  if (termins.length > MAX_TERMINS) throw new Error(`termins must contain at most ${MAX_TERMINS} items`);
  const drafts = termins.map((termin, index) => {
    const body = validateBody(termin, {
      description: { type: 'string', max: 255, nullable: true, allowEmpty: true },
      nominal: { type: 'number', min: 0, max: MAX_MONEY, required: true },
      progressPercent: { type: 'number', min: 0, max: 100, nullable: true },
    });
    const nominal = body.nominal as number;
    if (Math.round(nominal * 100) !== nominal * 100) throw new Error(`Invalid termins: nominal termin ${index + 1} maksimal 2 angka desimal`);
    return {
      description: typeof body.description === 'string' ? body.description.trim() || null : null,
      nominal,
      progressPercent: typeof body.progressPercent === 'number' ? body.progressPercent : null,
    };
  });
  return { project, termins: drafts, categoryIds: validateIdList({ categoryIds }, 'categoryIds') };
}

/** Foto proyek opsional: JPG, PNG, atau WEBP maksimal 5 MB. */
export function validateCostProjectImage(file: Express.Multer.File | undefined): CostProjectImage | undefined {
  if (!file) return undefined;
  if (!COST_PROJECT_IMAGE_TYPES.includes(file.mimetype)) throw new Error('Invalid image: foto harus JPG, PNG, atau WEBP');
  if (file.size > MAX_IMAGE_BYTES) throw new Error('Invalid image: ukuran foto maksimal 5 MB');
  return { originalname: file.originalname, mimetype: file.mimetype, buffer: file.buffer };
}
