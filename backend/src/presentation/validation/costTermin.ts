import type { CostTerminCategory } from '@prisma/client';
import { validateBody, type FieldRule } from '../../infrastructure/utils/RequestValidation.js';
import type { CostTerminAllocationInput, CostTerminCreateInput, CostTerminUpdateInput } from '../../usecases/cost/CostTerminUseCase.js';

export const COST_TERMIN_CATEGORIES: readonly CostTerminCategory[] = ['TERMIN', 'ADENDUM'];
const MAX_MONEY = 999_999_999_999_999;
const MAX_VOLUME = 999_999_999_999;
const MAX_ALLOCATIONS = 1000;

const RULES: Record<string, FieldRule> = {
  category: { type: 'string', values: COST_TERMIN_CATEGORIES, required: true },
  description: { type: 'string', max: 255, nullable: true, allowEmpty: true },
  nominal: { type: 'number', min: 0, max: MAX_MONEY, required: true },
  progressPercent: { type: 'number', min: 0, max: 100, nullable: true },
};

/** Paling banyak `places` angka di belakang koma, sesuai kolom Decimal di database. */
function assertPlaces(field: string, value: number, places: number) {
  if (!Number.isInteger(Math.round(value * 10 ** places * 1e6) / 1e6)) {
    throw new Error(`Invalid ${field}: maksimal ${places} angka di belakang koma`);
  }
}

function readTerminBody(input: unknown, partial: boolean) {
  const rules = partial ? Object.fromEntries(Object.entries(RULES).filter(([field]) => field !== 'category')) : RULES;
  const body = validateBody(input, rules, { partial });
  if (typeof body.description === 'string') body.description = body.description.trim() || null;
  if (typeof body.nominal === 'number') assertPlaces('nominal', body.nominal, 2);
  if (typeof body.progressPercent === 'number') assertPlaces('progressPercent', body.progressPercent, 2);
  return body;
}

/** Body tambah termin. Adendum baru dicatat di modul Adendum, bukan sebagai termin. */
export function validateCostTerminInput(input: unknown): CostTerminCreateInput {
  const body = readTerminBody(input, false) as CostTerminCreateInput;
  if (body.category === 'ADENDUM') throw new Error('Invalid category: catat adendum di tab Adendum');
  return body;
}

/** Body ubah termin; kategori tidak bisa diubah. */
export function validateCostTerminUpdate(input: unknown): CostTerminUpdateInput {
  return readTerminBody(input, true) as CostTerminUpdateInput;
}

/** Body `{ allocations: [{ wbsItemId, volume }] }`; volume harus lebih dari 0. */
export function validateTerminAllocations(input: unknown): CostTerminAllocationInput[] {
  const body = validateBody(input, { allocations: { type: 'array', required: true } });
  const list = body.allocations as unknown[];
  if (list.length > MAX_ALLOCATIONS) throw new Error(`allocations must contain at most ${MAX_ALLOCATIONS} items`);
  const allocations = list.map((entry) => {
    const allocation = validateBody(entry, {
      wbsItemId: { type: 'string', min: 1, max: 36, required: true },
      volume: { type: 'number', min: 0, max: MAX_VOLUME, required: true },
    }) as CostTerminAllocationInput;
    if (allocation.volume <= 0) throw new Error('Invalid volume: volume alokasi harus lebih dari 0');
    assertPlaces('volume', allocation.volume, 3);
    return allocation;
  });
  if (new Set(allocations.map((allocation) => allocation.wbsItemId)).size !== allocations.length) {
    throw new Error('Invalid allocations: pekerjaan tidak boleh ganda');
  }
  return allocations;
}
