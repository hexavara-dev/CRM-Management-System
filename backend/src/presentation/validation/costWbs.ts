import { validateBody, type FieldRule } from '../../infrastructure/utils/RequestValidation.js';
import type { CostWbsCostInput, CostWbsCreateInput, CostWbsUpdateInput } from '../../usecases/cost/CostWbsUseCase.js';

const MAX_MONEY = 999_999_999_999_999;
const MAX_VOLUME = 999_999_999_999;
const MAX_COSTS = 100;

const RULES: Record<string, FieldRule> = {
  parentId: { type: 'string', max: 36, nullable: true },
  description: { type: 'string', min: 1, max: 500, required: true },
  volume: { type: 'number', min: 0, max: MAX_VOLUME },
  unit: { type: 'string', max: 20, nullable: true, allowEmpty: true },
  costs: { type: 'array' },
};

/** Paling banyak `places` angka di belakang koma, sesuai kolom Decimal di database. */
function assertPlaces(field: string, value: number, places: number) {
  if (!Number.isInteger(Math.round(value * 10 ** places * 1e6) / 1e6)) {
    throw new Error(`Invalid ${field}: maksimal ${places} angka di belakang koma`);
  }
}

function parseCosts(value: unknown): CostWbsCostInput[] {
  const list = value as unknown[];
  if (list.length > MAX_COSTS) throw new Error(`costs must contain at most ${MAX_COSTS} items`);
  const costs = list.map((entry) => {
    const cost = validateBody(entry, {
      categoryId: { type: 'string', min: 1, max: 36, required: true },
      unitCost: { type: 'number', min: 0, max: MAX_MONEY, required: true },
    }) as CostWbsCostInput;
    assertPlaces('unitCost', cost.unitCost, 2);
    return cost;
  });
  if (new Set(costs.map((cost) => cost.categoryId)).size !== costs.length) {
    throw new Error('Invalid costs: kategori CBS tidak boleh ganda');
  }
  return costs;
}

/** Body tambah pekerjaan WBS. */
export function validateCostWbsInput(input: unknown): CostWbsCreateInput {
  return readWbsBody(input, false) as CostWbsCreateInput;
}

/** Body ubah pekerjaan WBS; induk tidak bisa dipindah lewat ubah. */
export function validateCostWbsUpdate(input: unknown): CostWbsUpdateInput {
  return readWbsBody(input, true);
}

function readWbsBody(input: unknown, partial: boolean): CostWbsCreateInput | CostWbsUpdateInput {
  const rules = partial ? Object.fromEntries(Object.entries(RULES).filter(([field]) => field !== 'parentId')) : RULES;
  const body = validateBody(input, rules, { partial });
  const result: Record<string, unknown> = {};
  for (const [field, value] of Object.entries(body)) {
    if (field === 'costs') {
      result.costs = parseCosts(value);
    } else if (typeof value === 'string') {
      const trimmed = value.trim();
      if (field === 'description' && !trimmed) throw new Error('description cannot be empty');
      result[field] = trimmed || (field === 'description' ? trimmed : null);
    } else {
      result[field] = value;
    }
  }
  if (typeof result.volume === 'number') assertPlaces('volume', result.volume, 3);
  return result as CostWbsCreateInput;
}

/** Induk tujuan pemindahan; null = jadi pekerjaan paling atas. */
export function validateWbsReparent(input: unknown): string | null {
  const body = validateBody(input, { parentId: { type: 'string', max: 36, nullable: true, required: true } }) as { parentId: string | null };
  return body.parentId;
}

/** Tujuan drag & drop: induk (null = paling atas) dan urutan di antara saudara (0 = paling atas). */
export function validateWbsPlace(input: unknown): { parentId: string | null; index: number } {
  return validateBody(input, {
    parentId: { type: 'string', max: 36, nullable: true, required: true },
    index: { type: 'number', integer: true, min: 0, max: 100_000, required: true },
  }) as { parentId: string | null; index: number };
}

export function validateWbsMove(input: unknown): 'up' | 'down' {
  const body = validateBody(input, { direction: { type: 'string', values: ['up', 'down'], required: true } });
  return body.direction as 'up' | 'down';
}
