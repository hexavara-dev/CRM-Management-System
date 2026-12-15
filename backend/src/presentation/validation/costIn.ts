import { validateBody } from '../../infrastructure/utils/RequestValidation.js';
import type { CostInCreateInput, CostInProof } from '../../usecases/cost/CostInUseCase.js';

export const COST_IN_PROOF_TYPES: readonly string[] = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const MAX_MONEY = 999_999_999_999_999;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/;

/** Tanggal hari ini (YYYY-MM-DD) di zona waktu Indonesia bagian barat. */
export function todayInJakarta(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(now);
}

/**
 * Body multipart catat/ubah pemasukan; semua field berupa teks. terminId kosong = pemasukan langsung ke proyek.
 * Tanggal YYYY-MM-DD dan tidak di masa depan, nominal > 0 dengan paling banyak 2 angka di belakang koma.
 */
export function validateCostInInput(input: unknown, now = new Date()): CostInCreateInput {
  const body = validateBody(input, {
    terminId: { type: 'string', max: 36, allowEmpty: true },
    transactionDate: { type: 'string', required: true },
    description: { type: 'string', max: 255, required: true },
    amount: { type: 'string', max: 30, required: true },
    accountId: { type: 'string', max: 36, required: true },
  }) as { terminId?: string; transactionDate: string; description: string; amount: string; accountId: string };

  const date = body.transactionDate.trim();
  const parsed = new Date(`${date}T00:00:00Z`);
  if (!DATE_PATTERN.test(date) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new Error('Invalid transactionDate: gunakan format YYYY-MM-DD');
  }
  if (date > todayInJakarta(now)) throw new Error('Invalid transactionDate: tanggal tidak boleh di masa depan');

  const amountText = body.amount.trim();
  if (!AMOUNT_PATTERN.test(amountText)) throw new Error('Invalid amount: nominal berupa angka dengan maksimal 2 angka di belakang koma');
  const amount = Number(amountText);
  if (amount <= 0) throw new Error('Invalid amount: nominal harus lebih dari 0');
  if (amount > MAX_MONEY) throw new Error('Invalid amount: nominal terlalu besar');

  const description = body.description.trim();
  if (!description) throw new Error('description is required');

  const accountId = body.accountId.trim();
  if (!accountId) throw new Error('accountId is required');

  return { terminId: body.terminId?.trim() || null, transactionDate: parsed, description, amount, accountId };
}

/** File bukti wajib: PDF, JPG, PNG, atau WEBP (batas 10 MB dijaga multer). */
export function validateCostInProof(file: Express.Multer.File | undefined): CostInProof {
  if (!file) throw new Error('proof is required');
  if (!COST_IN_PROOF_TYPES.includes(file.mimetype)) throw new Error('Invalid proof: bukti harus PDF, JPG, PNG, atau WEBP');
  return { originalname: file.originalname, mimetype: file.mimetype, buffer: file.buffer };
}

/** Bukti opsional saat ubah pemasukan; bila dikirim tetap divalidasi. */
export function validateOptionalCostInProof(file: Express.Multer.File | undefined): CostInProof | undefined {
  return file ? validateCostInProof(file) : undefined;
}
