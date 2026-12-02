import { validateBody, type FieldRule } from '../../../infrastructure/utils/RequestValidation.js';
import type { AttributeInput } from '../../../usecases/product/ProductUseCase.js';
import type { AttributeDefinitionInput } from '../../../usecases/product/AttributeUseCase.js';
import { DATA_TYPES, INT_MAX } from './constants.js';

/** product_attributes.value keeps two decimals; when omitted the use case stores 0. */
const attributeValueRule: FieldRule = {
  type: 'number',
  min: -INT_MAX,
  max: INT_MAX,
};

/** Master data: the definition of an attribute. */
const masterAttributeDefinitionRules: Record<string, FieldRule> = {
  name: { type: 'string', required: true, max: 150 },
  // Accepted only for backward compatibility; AttributeUseCase derives the stored code from name.
  code: { type: 'string', max: 100 },
  dataType: { type: 'string', required: true, values: DATA_TYPES },
  source: { type: 'string', values: ['UNIT_TYPE', 'PROJECT'] },
  iconKey: { type: 'string', nullable: true, max: 50 },
  unit: { type: 'string', nullable: true, allowEmpty: true, max: 30 },
  isActive: { type: 'boolean' },
};

/** Attribute sent with a new product: definition (found or created by code) plus value. */
export const newAttributeRules: Record<string, FieldRule> = {
  ...masterAttributeDefinitionRules,
  code: { type: 'string', required: true, max: 100 },
  value: attributeValueRule,
};

/** Pivot: the value of a master attribute for a product (facility) or type variant (specification). */
const attributeRules: Record<string, FieldRule> = {
  typeVariantId: { type: 'string', nullable: true, max: 36 },
  attributeId: { type: 'string', required: true, max: 36 },
  value: attributeValueRule,
};

export const validateAttribute = (body: unknown, partial = false) =>
  validateBody(body, attributeRules, { partial }) as AttributeInput;

export const validateAttributeDefinition = (body: unknown, partial = false) =>
  validateBody(body, masterAttributeDefinitionRules, { partial }) as AttributeDefinitionInput;
