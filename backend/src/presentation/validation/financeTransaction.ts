import type { FinanceTransactionSource, FinanceTransactionStatus, FinanceTransactionType } from '@prisma/client';
import { parsePagination, parseSearch, validateBody } from '../../infrastructure/utils/RequestValidation.js';
import type { FinanceTransactionFile, FinanceTransactionFilters, FinanceTransactionInput } from '../../usecases/finance/FinanceTransactionUseCase.js';
import { COST_IN_PROOF_TYPES, todayInJakarta } from './costIn.js';

export const FINANCE_TRANSACTION_TYPES: readonly FinanceTransactionType[] = ['INCOME', 'EXPENSE', 'TRANSFER'];
export const FINANCE_TRANSACTION_STATUSES: readonly FinanceTransactionStatus[] = ['PENDING', 'CONFIRMED', 'REJECTED'];
const SOURCES: readonly FinanceTransactionSource[] = ['MANUAL', 'COST_IN', 'COST_OUT'];
export const MAX_FINANCE_ATTACHMENTS = 5;
const MAX_MONEY = 999_999_999_999_999;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function parseDate(value: string, field: string) {
  const date = value.trim();
  const parsed = new Date(`${date}T00:00:00Z`);
  if (!DATE_PATTERN.test(date) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new Error(`Invalid ${field}: gunakan format YYYY-MM-DD`);
  }
  return parsed;
}

const optionalId = (value: string | undefined) => (value && value.trim() ? value.trim() : null);

/** Body multipart tambah/ubah transaksi. Angka dikirim sebagai teks dari FormData. */
export function validateFinanceTransactionInput(input: unknown, now = new Date()): FinanceTransactionInput {
  const body = validateBody(input, {
    type: { type: 'string', values: FINANCE_TRANSACTION_TYPES, required: true },
    accountId: { type: 'string', min: 1, max: 36, required: true },
    targetAccountId: { type: 'string', max: 36, allowEmpty: true },
    categoryId: { type: 'string', max: 36, allowEmpty: true },
    projectId: { type: 'string', max: 36, allowEmpty: true },
    transactionDate: { type: 'string', required: true },
    amount: { type: 'string', min: 1, max: 30, required: true },
    description: { type: 'string', max: 255, allowEmpty: true },
  }) as Record<string, string | undefined>;

  const transactionDate = parseDate(body.transactionDate!, 'transactionDate');
  if (body.transactionDate!.trim() > todayInJakarta(now)) throw new Error('Invalid transactionDate: tanggal tidak boleh di masa depan');
  const amountText = body.amount!.trim();
  if (!/^\d{1,15}(\.\d{1,2})?$/.test(amountText)) throw new Error('Invalid amount: angka positif, maksimal 2 angka di belakang koma');
  const amount = Number(amountText);
  if (amount <= 0 || amount > MAX_MONEY) throw new Error('Invalid amount: harus lebih dari 0');

  return {
    type: body.type as FinanceTransactionType,
    accountId: body.accountId!.trim(),
    targetAccountId: optionalId(body.targetAccountId),
    categoryId: optionalId(body.categoryId),
    projectId: optionalId(body.projectId),
    transactionDate,
    amount,
    description: body.description?.trim() || null,
  };
}

export function validateFinanceTransactionFiles(files: Express.Multer.File[] | undefined, required: boolean): FinanceTransactionFile[] {
  const list = files ?? [];
  if (required && !list.length) throw new Error('attachments is required');
  if (list.length > MAX_FINANCE_ATTACHMENTS) throw new Error(`Invalid attachments: maksimal ${MAX_FINANCE_ATTACHMENTS} file`);
  for (const file of list) {
    if (!COST_IN_PROOF_TYPES.includes(file.mimetype)) throw new Error('Invalid attachments: file harus PDF, JPG, PNG, atau WEBP');
  }
  return list.map((file) => ({ originalname: file.originalname, mimetype: file.mimetype, size: file.size, buffer: file.buffer }));
}

export function validateFinanceTransactionReject(input: unknown): string {
  const body = validateBody(input, { reason: { type: 'string', max: 1000, required: true } }) as { reason: string };
  const reason = body.reason.trim();
  if (!reason) throw new Error('reason is required');
  return reason;
}

export function pick<T extends string>(value: unknown, values: readonly T[], field: string): T | undefined {
  if (value === undefined || value === '') return undefined;
  if (typeof value !== 'string' || !values.includes(value as T)) throw new Error(`${field} must be one of: ${values.join(', ')}`);
  return value as T;
}

export function validateFinanceTransactionQuery(query: Record<string, unknown>): FinanceTransactionFilters {
  const { page, limit } = parsePagination(query, 10);
  const filters: FinanceTransactionFilters = {
    page,
    limit,
    search: parseSearch(query),
    type: pick(query.type, FINANCE_TRANSACTION_TYPES, 'type'),
    status: pick(query.status, FINANCE_TRANSACTION_STATUSES, 'status'),
    source: pick(query.source, SOURCES, 'source'),
    scope: pick(query.scope, ['project', 'company'] as const, 'scope'),
  };
  if (typeof query.accountId === 'string' && query.accountId) {
    if (query.accountId.length > 36) throw new Error('Invalid accountId');
    filters.accountId = query.accountId;
  }
  if (typeof query.categoryId === 'string' && query.categoryId) {
    if (query.categoryId.length > 36) throw new Error('Invalid categoryId');
    filters.categoryId = query.categoryId;
  }
  if (typeof query.from === 'string' && query.from) filters.from = parseDate(query.from, 'from');
  if (typeof query.to === 'string' && query.to) filters.to = parseDate(query.to, 'to');
  if (filters.from && filters.to && filters.from > filters.to) throw new Error('Invalid period: tanggal awal melewati tanggal akhir');
  return filters;
}
