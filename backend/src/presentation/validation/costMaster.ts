import type { CostCategoryType } from '@prisma/client';
import { parsePagination, parseSearch, validateBody, type FieldRule } from '../../infrastructure/utils/RequestValidation.js';
import {
  COST_MASTER_KINDS,
  type CostMasterFilters,
  type CostMasterInput,
  type CostMasterKind,
} from '../../usecases/cost/CostMasterUseCase.js';

export const COST_CATEGORY_TYPES: readonly CostCategoryType[] = ['PER_ITEM', 'BORONGAN'];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^[0-9+()\-\s]{6,30}$/;

const optionalText = (max: number): FieldRule => ({ type: 'string', max, nullable: true, allowEmpty: true });
const isActive: FieldRule = { type: 'boolean' };

const RULES: Record<CostMasterKind, Record<string, FieldRule>> = {
  categories: {
    name: { type: 'string', min: 1, max: 100, required: true },
    costType: { type: 'string', values: COST_CATEGORY_TYPES, required: true },
    description: optionalText(1000),
    isActive,
  },
  vendors: {
    name: { type: 'string', min: 1, max: 150, required: true },
    contactPerson: optionalText(150),
    phone: optionalText(30),
    email: optionalText(255),
    address: optionalText(1000),
    isActive,
  },
  'item-descriptions': {
    description: { type: 'string', min: 1, max: 191, required: true },
    isActive,
  },
};

export function parseCostMasterKind(value: unknown): CostMasterKind {
  if (typeof value !== 'string' || !(COST_MASTER_KINDS as readonly string[]).includes(value)) {
    throw new Error('Cost master data not found');
  }
  return value as CostMasterKind;
}

/** Body tambah/ubah. String opsional yang kosong disimpan sebagai null; nama dirapikan. */
export function validateCostMasterInput(kind: CostMasterKind, input: unknown, partial = false): CostMasterInput {
  const body = validateBody(input, RULES[kind], { partial });
  const result: Record<string, unknown> = {};
  for (const [field, value] of Object.entries(body)) {
    if (typeof value === 'string') {
      const trimmed = value.trim();
      const required = RULES[kind][field]?.required;
      if (required && !trimmed) throw new Error(`${field} cannot be empty`);
      result[field] = trimmed || (required ? trimmed : null);
    } else {
      result[field] = value;
    }
  }
  if (typeof result.email === 'string' && !EMAIL.test(result.email)) throw new Error('Invalid email: format email tidak valid');
  if (typeof result.phone === 'string' && !PHONE.test(result.phone)) {
    throw new Error('Invalid phone: hanya angka, spasi, +, -, dan tanda kurung (6-30 karakter)');
  }
  return result as CostMasterInput;
}

export function validateCostMasterQuery(kind: CostMasterKind, query: Record<string, unknown>): CostMasterFilters {
  const { page, limit } = parsePagination(query, 10);
  const filters: CostMasterFilters = { page, limit, search: parseSearch(query) };
  if (query.isActive !== undefined && query.isActive !== '') {
    if (query.isActive !== 'true' && query.isActive !== 'false') throw new Error('isActive must be true or false');
    filters.isActive = query.isActive === 'true';
  }
  if (kind === 'categories' && query.costType !== undefined && query.costType !== '') {
    if (!COST_CATEGORY_TYPES.includes(query.costType as CostCategoryType)) {
      throw new Error(`costType must be one of: ${COST_CATEGORY_TYPES.join(', ')}`);
    }
    filters.costType = query.costType as CostCategoryType;
  }
  return filters;
}
