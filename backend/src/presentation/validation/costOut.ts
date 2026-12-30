import type { CostOutStatus } from '@prisma/client';
import { validateBody } from '../../infrastructure/utils/RequestValidation.js';
import type { CostOutCreateInput, CostOutFile, CostOutItemInput, CostOutPaymentInput } from '../../usecases/cost/CostOutUseCase.js';
import { COST_IN_PROOF_TYPES, todayInJakarta } from './costIn.js';

export const COST_OUT_STATUSES: readonly CostOutStatus[] = ['PENDING', 'IN_REVIEW', 'APPROVED', 'REJECTED'];
const MAX_ITEMS = 100;
const MAX_MONEY = 999_999_999_999_999;
const MAX_QUANTITY = 999_999_999_999;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Paling banyak `places` angka di belakang koma, sesuai kolom Decimal di database. */
function assertPlaces(field: string, value: number, places: number) {
  if (!Number.isInteger(Math.round(value * 10 ** places * 1e6) / 1e6)) {
    throw new Error(`Invalid ${field}: maksimal ${places} angka di belakang koma`);
  }
}

function readItems(raw: string): CostOutItemInput[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Invalid items: format rincian item tidak valid');
  }
  if (!Array.isArray(parsed) || parsed.length === 0) throw new Error('Invalid items: isi minimal satu item');
  if (parsed.length > MAX_ITEMS) throw new Error(`Invalid items: maksimal ${MAX_ITEMS} item`);
  return parsed.map((entry) => {
    const item = validateBody(entry, {
      categoryId: { type: 'string', min: 1, max: 36, required: true },
      description: { type: 'string', max: 191, required: true },
      unitCost: { type: 'number', min: 0, max: MAX_MONEY, required: true },
      quantity: { type: 'number', min: 0, max: MAX_QUANTITY, required: true },
    }) as CostOutItemInput;
    item.description = item.description.trim();
    if (!item.description) throw new Error('Invalid items: keterangan item wajib diisi');
    if (item.quantity <= 0) throw new Error('Invalid items: jumlah harus lebih dari 0');
    assertPlaces('unitCost', item.unitCost, 2);
    assertPlaces('quantity', item.quantity, 3);
    return item;
  });
}

/**
 * Body multipart ajukan pengeluaran; semua field berupa teks dan `items` berupa JSON
 * `[{ categoryId, description, unitCost, quantity }]`. Tanggal YYYY-MM-DD dan tidak di masa depan.
 */
export function validateCostOutInput(input: unknown, now = new Date()): CostOutCreateInput {
  // WBS dan vendor opsional: form mengirim string kosong bila tidak dipilih.
  const raw = input && typeof input === 'object' ? { ...(input as Record<string, unknown>) } : input;
  if (raw && typeof raw === 'object') {
    const fields = raw as Record<string, unknown>;
    for (const key of ['wbsItemId', 'vendorId']) if (typeof fields[key] === 'string' && !(fields[key] as string).trim()) delete fields[key];
  }
  const body = validateBody(raw, {
    wbsItemId: { type: 'string', max: 36 },
    vendorId: { type: 'string', max: 36 },
    activityName: { type: 'string', max: 150, required: true },
    transactionDate: { type: 'string', required: true },
    items: { type: 'string', max: 200_000, required: true },
  }) as { wbsItemId?: string; vendorId?: string; activityName: string; transactionDate: string; items: string };

  const date = body.transactionDate.trim();
  const parsed = new Date(`${date}T00:00:00Z`);
  if (!DATE_PATTERN.test(date) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new Error('Invalid transactionDate: gunakan format YYYY-MM-DD');
  }
  if (date > todayInJakarta(now)) throw new Error('Invalid transactionDate: tanggal tidak boleh di masa depan');

  const activityName = body.activityName.trim();
  if (!activityName) throw new Error('activityName is required');

  return { wbsItemId: body.wbsItemId?.trim() || null, vendorId: body.vendorId?.trim() || null, activityName, transactionDate: parsed, items: readItems(body.items) };
}

/** Nota atau bukti pembayaran wajib: PDF, JPG, PNG, atau WEBP (batas 10 MB dijaga multer). */
export function validateCostOutFile(file: Express.Multer.File | undefined, field: 'nota' | 'paymentProof'): CostOutFile {
  if (!file) throw new Error(`${field} is required`);
  if (!COST_IN_PROOF_TYPES.includes(file.mimetype)) throw new Error(`Invalid ${field}: file harus PDF, JPG, PNG, atau WEBP`);
  return { originalname: file.originalname, mimetype: file.mimetype, buffer: file.buffer };
}

/** Body `{ reason }` tolak pengeluaran. */
/** Rekening pembayar, kategori pengeluaran Finance, dan tanggal bayar opsional (default hari ini WIB, boleh mundur, tidak boleh masa depan). */
export function validateCostOutPayment(input: unknown, now = new Date()): CostOutPaymentInput {
  const body = validateBody(input, {
    accountId: { type: 'string', max: 36, required: true },
    categoryId: { type: 'string', max: 36, required: true },
    paymentDate: { type: 'string', max: 10 },
  }) as { accountId: string; categoryId: string; paymentDate?: string };
  const accountId = body.accountId.trim();
  const categoryId = body.categoryId.trim();
  if (!accountId) throw new Error('accountId is required');
  if (!categoryId) throw new Error('categoryId is required');
  const today = todayInJakarta(now);
  const date = body.paymentDate?.trim() || today;
  const parsed = new Date(`${date}T00:00:00Z`);
  if (!DATE_PATTERN.test(date) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new Error('Invalid paymentDate: gunakan format YYYY-MM-DD');
  }
  if (date > today) throw new Error('Invalid paymentDate: tanggal bayar tidak boleh di masa depan');
  return { accountId, categoryId, paymentDate: parsed };
}

export function validateCostOutReject(input: unknown): string {
  const body = validateBody(input, { reason: { type: 'string', max: 1000, required: true } }) as { reason: string };
  const reason = body.reason.trim();
  if (!reason) throw new Error('reason is required');
  return reason;
}

/** Query `?status=` opsional. */
export function validateCostOutStatus(value: unknown): CostOutStatus | undefined {
  if (value === undefined || value === '') return undefined;
  if (typeof value !== 'string' || !COST_OUT_STATUSES.includes(value as CostOutStatus)) {
    throw new Error(`Invalid status: gunakan salah satu ${COST_OUT_STATUSES.join(', ')}`);
  }
  return value as CostOutStatus;
}
