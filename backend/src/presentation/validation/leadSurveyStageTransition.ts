import { validateBody, type FieldRule } from '../../infrastructure/utils/RequestValidation.js';
import { MAX_DEAL_DOCUMENTS, type DealDocumentInput } from '../../usecases/deal/dealDocuments.js';

const transitionRules: Record<string, FieldRule> = {
  targetStageId: { type: 'string', required: true, max: 36 },
  expectedSourceStageId: { type: 'string', required: true, max: 36 },
  documents: { type: 'array' },
};

const documentRules: Record<string, FieldRule> = {
  name: { type: 'string', required: true, max: 150 },
  fileIndex: { type: 'number', required: true, integer: true, min: 0, max: MAX_DEAL_DOCUMENTS - 1 },
};

const viewingRules: Record<string, FieldRule> = {
  customerId: { type: 'string', required: true, max: 36 },
  actorId: { type: 'string', max: 36, nullable: true, allowEmpty: true },
  statusId: { type: 'string', max: 36, nullable: true, allowEmpty: true },
  unitId: { type: 'string', required: true, max: 36 },
  scheduledAt: { type: 'date', required: true },
  durationMinutes: { type: 'number', integer: true, min: 15, max: 480, nullable: true },
  name: { type: 'string', max: 150, nullable: true, allowEmpty: true },
  email: { type: 'string', max: 255, nullable: true, allowEmpty: true },
  notes: { type: 'string', max: 10000, nullable: true, allowEmpty: true },
};

export type LeadSurveyStageTransitionInput = {
  targetStageId: string;
  expectedSourceStageId: string;
  documents: DealDocumentInput[];
  viewing: {
    customerId: string;
    actorId?: string | null;
    statusId?: string | null;
    unitId: string;
    scheduledAt: Date;
    durationMinutes?: number | null;
    name?: string | null;
    email?: string | null;
    notes?: string | null;
  };
};

/** Transisi ke fase survey dan pembuatan Visit dikirim sebagai satu multipart request. */
export function parseLeadSurveyStageTransition(body: unknown): LeadSurveyStageTransitionInput {
  let source = (body ?? {}) as Record<string, unknown>;
  if (typeof source.payload === 'string') {
    try {
      source = JSON.parse(source.payload) as Record<string, unknown>;
    } catch {
      throw new Error('Invalid Lead survey stage transition payload');
    }
  }
  const data = validateBody(source, transitionRules, { allowUnknown: ['viewing'] }) as Omit<LeadSurveyStageTransitionInput, 'documents' | 'viewing'> & {
    documents?: unknown[];
  };
  const documents = data.documents ?? [];
  if (documents.length > MAX_DEAL_DOCUMENTS) throw new Error('Invalid lead documents');
  const viewing = source.viewing;
  if (!viewing || typeof viewing !== 'object' || Array.isArray(viewing)) throw new Error('viewing is required');
  return {
    ...data,
    documents: documents.map((item) => validateBody(item, documentRules) as DealDocumentInput),
    viewing: validateBody(viewing, viewingRules) as LeadSurveyStageTransitionInput['viewing'],
  };
}
