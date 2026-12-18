import type { DealLostRequestStatus, DealPaymentStatus, DealPaymentType } from '@prisma/client';
import { validateBody } from '../../infrastructure/utils/RequestValidation.js';
import type { FinancingBankInput } from '../../usecases/deal/FinancingBankUseCase.js';
import type { PaymentInput } from '../../usecases/deal/DealDetailUseCase.js';

const paymentRules = {
  type: { type: 'string' as const, values: ['ITJ', 'DP', 'SETTLEMENT', 'OTHER'] },
  stageName: { type: 'string' as const, min: 1, max: 150 },
  amount: { type: 'number' as const, integer: true, min: 1, max: Number.MAX_SAFE_INTEGER },
  status: { type: 'string' as const, values: ['PENDING', 'PAID', 'CANCELLED'] },
  dueDate: { type: 'date' as const, nullable: true },
  paidAt: { type: 'date' as const, nullable: true },
  notes: { type: 'string' as const, max: 10000, nullable: true, allowEmpty: true },
};

export function validatePayment(input: unknown, partial = false): PaymentInput | Partial<PaymentInput> {
  const result = validateBody(
    input,
    partial
      ? paymentRules
      : {
          ...paymentRules,
          type: { ...paymentRules.type, required: true },
          stageName: { ...paymentRules.stageName, required: true },
          amount: { ...paymentRules.amount, required: true },
        },
    { partial }
  );
  return {
    ...(result.type !== undefined ? { type: result.type as DealPaymentType } : {}),
    ...(result.stageName !== undefined ? { stageName: result.stageName as string } : {}),
    ...(result.amount !== undefined ? { amount: result.amount as number } : {}),
    ...(result.status !== undefined ? { status: result.status as DealPaymentStatus } : {}),
    ...(result.dueDate !== undefined ? { dueDate: result.dueDate as Date | null } : {}),
    ...(result.paidAt !== undefined ? { paidAt: result.paidAt as Date | null } : {}),
    ...(result.notes !== undefined ? { notes: result.notes as string | null } : {}),
  };
}

/**
 * Lost Deal cukup berisi catatan (kronologi). `reason` opsional untuk klien lama;
 * bila kosong diambil dari baris pertama catatan sebagai ringkasan.
 */
export function validateLostRequest(input: unknown) {
  const result = validateBody(input, {
    reason: { type: 'string', min: 1, max: 500 },
    chronology: { type: 'string', required: true, min: 1, max: 10000 },
  });
  const chronology = (result.chronology as string).trim();
  if (!chronology) throw new Error('chronology is required');
  const summary = ((result.reason as string | undefined)?.trim() || chronology.split(/\r?\n/)[0]!.trim()).slice(0, 191);
  return { reason: summary, chronology };
}

/** Query halaman Lost Deals; nilai tidak dikenal ditolak agar filter tidak diam-diam diabaikan. */
export function validateLostListQuery(input: Record<string, unknown>) {
  const text = (key: string, max: number) => {
    const value = input[key];
    if (value === undefined || value === '') return undefined;
    if (typeof value !== 'string' || value.length > max) throw new Error(`Invalid ${key}`);
    return value;
  };
  const date = (key: string, endOfDay = false) => {
    const value = text(key, 30);
    if (!value) return undefined;
    const parsed = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}` : value);
    if (Number.isNaN(parsed.getTime())) throw new Error(`Invalid ${key}`);
    return parsed;
  };
  const integer = (key: string, fallback: number, max: number) => {
    const value = text(key, 6);
    if (!value) return fallback;
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) throw new Error(`Invalid ${key}`);
    return parsed;
  };
  const status = text('status', 20);
  if (status && !['PENDING', 'APPROVED', 'REJECTED'].includes(status)) throw new Error('Invalid status');
  return {
    status: status as DealLostRequestStatus | undefined,
    search: text('search', 100),
    reason: text('reason', 500),
    requestedById: text('requestedById', 36),
    from: date('from'),
    to: date('to', true),
    page: integer('page', 1, 100000),
    limit: integer('limit', 10, 100),
  };
}

export function validateLostReview(input: unknown) {
  const result = validateBody(input, {
    reviewNotes: { type: 'string', max: 10000, allowEmpty: true, nullable: true },
  });
  return { reviewNotes: result.reviewNotes as string | null | undefined };
}

const bankRules = {
  name: { type: 'string' as const, min: 1, max: 150 },
  logoUrl: { type: 'string' as const, max: 2000, nullable: true, allowEmpty: true },
  isActive: { type: 'boolean' as const },
};

export function validateBank(input: unknown, partial = false): FinancingBankInput | Partial<FinancingBankInput> {
  const result = validateBody(
    input,
    partial ? bankRules : { ...bankRules, name: { ...bankRules.name, required: true } },
    { partial }
  );
  return {
    ...(result.name !== undefined ? { name: result.name as string } : {}),
    ...(result.logoUrl !== undefined ? { logoUrl: result.logoUrl as string | null } : {}),
    ...(result.isActive !== undefined ? { isActive: result.isActive as boolean } : {}),
  };
}
