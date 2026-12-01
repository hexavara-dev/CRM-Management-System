import { validateBody, type FieldRule } from '../../../infrastructure/utils/RequestValidation.js';
import type { LeadFormSubmission } from '../../../usecases/crm/LeadFormSubmissionUseCase.js';
import { MAX_DEAL_DOCUMENTS, type DealDocumentInput } from '../../../usecases/deal/dealDocuments.js';

const MAX_VALUES = 60;

const rules: Record<string, FieldRule> = {
  templateVersionId: { type: 'string', required: true, max: 36 },
  values: { type: 'array' },
};

/**
 * Bentuk dasar isian form. Nilai per field divalidasi use case terhadap versi template,
 * karena aturan tiap field (tipe, wajib, pilihan) tersimpan di template.
 */
export function validateLeadFormSubmission(body: unknown): LeadFormSubmission {
  const { values, ...rest } = (body ?? {}) as Record<string, unknown>;
  const data = validateBody(rest, { templateVersionId: rules.templateVersionId as FieldRule }) as {
    templateVersionId: string;
  };
  if (!values || typeof values !== 'object' || Array.isArray(values)) {
    throw new Error('values must be an object');
  }
  if (Object.keys(values).length > MAX_VALUES) throw new Error(`values must contain at most ${MAX_VALUES} fields`);
  return { templateVersionId: data.templateVersionId, values: values as Record<string, unknown> };
}

const documentRules: Record<string, FieldRule> = {
  name: { type: 'string', required: true, max: 150 },
  fileIndex: { type: 'number', required: true, integer: true, min: 0, max: MAX_DEAL_DOCUMENTS - 1 },
};

/**
 * Add Lead dengan evidence: multipart mengirim isian sebagai JSON di field `payload`
 * beserta daftar `documents`. Tanpa berkas, JSON biasa tetap diterima seperti sebelumnya.
 */
export function parseLeadFormSubmissionWithDocuments(body: unknown): {
  submission: LeadFormSubmission;
  documents: DealDocumentInput[];
} {
  let source = (body ?? {}) as Record<string, unknown>;
  if (typeof source.payload === 'string') {
    try {
      source = JSON.parse(source.payload) as Record<string, unknown>;
    } catch {
      throw new Error('Invalid lead form payload');
    }
  }
  const { documents: rawDocuments, ...submission } = source;
  const documents = rawDocuments === undefined ? [] : rawDocuments;
  if (!Array.isArray(documents) || documents.length > MAX_DEAL_DOCUMENTS) throw new Error('Invalid lead documents');
  return {
    submission: validateLeadFormSubmission(submission),
    documents: documents.map((item) => validateBody(item, documentRules) as DealDocumentInput),
  };
}
