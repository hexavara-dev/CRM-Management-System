import { validateBody, type FieldRule } from '../../../infrastructure/utils/RequestValidation.js';
import { ARCHIVE_CATEGORY_COLORS, type LeadArchiveCategoryInput } from '../../../usecases/crm/LeadArchiveCategoryUseCase.js';

const rules: Record<string, FieldRule> = {
  name: { type: 'string', required: true, max: 100 },
  color: { type: 'string', required: true, values: ARCHIVE_CATEGORY_COLORS },
  isActive: { type: 'boolean' },
};

const idPattern = /^[0-9a-f-]{36}$/i;

function validate(body: unknown, partial: boolean): LeadArchiveCategoryInput {
  const data = validateBody(body, rules, { partial }) as LeadArchiveCategoryInput;
  if (typeof data.name === 'string') {
    data.name = data.name.trim();
    if (!data.name) throw new Error('name is required');
  }
  return data;
}

export const validateLeadArchiveCategoryCreate = (body: unknown) => validate(body, false);
export const validateLeadArchiveCategoryUpdate = (body: unknown) => validate(body, true);

export function validateLeadArchiveCategoryReorder(body: unknown) {
  const { ids } = validateBody(body, { ids: { type: 'array', required: true } }) as { ids: unknown[] };
  if (ids.length < 1 || ids.length > 100) throw new Error('ids must contain between 1 and 100 IDs');
  if (!ids.every((id) => typeof id === 'string' && idPattern.test(id))) throw new Error('ids must contain valid IDs');
  if (new Set(ids).size !== ids.length) throw new Error('ids must not contain duplicates');
  return ids as string[];
}

export function parseLeadArchiveCategoryFilters(query: Record<string, unknown>) {
  const filters: { search?: string; isActive?: boolean } = {};
  if (typeof query.search === 'string' && query.search.trim()) filters.search = query.search.trim().slice(0, 100);
  if (query.status !== undefined && query.status !== '') {
    if (query.status !== 'active' && query.status !== 'inactive') {
      throw new Error('status must be active or inactive');
    }
    filters.isActive = query.status === 'active';
  }
  return filters;
}
