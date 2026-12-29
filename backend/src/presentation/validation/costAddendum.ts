import { validateBody } from '../../infrastructure/utils/RequestValidation.js';
import type { CostAddendumDocument, CostAddendumInput } from '../../usecases/cost/CostAddendumUseCase.js';
import { COST_IN_PROOF_TYPES } from './costIn.js';

const MAX_MONEY = 999_999_999_999_999;
const MAX_CHANGES = 20;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/;

/**
 * Body multipart tambah/ubah adendum; semua field berupa teks. `changes` = JSON array string (1–20 poin, maks. 255 karakter),
 * nilai kontrak > 0 dengan paling banyak 2 angka di belakang koma.
 */
export function validateCostAddendumInput(input: unknown): CostAddendumInput & { removeDocument: boolean } {
  const body = validateBody(input, {
    number: { type: 'string', max: 50, required: true },
    date: { type: 'string', required: true },
    changes: { type: 'string', max: 10_000, required: true },
    contractValue: { type: 'string', max: 30, required: true },
    removeDocument: { type: 'string', max: 5 },
  }) as { number: string; date: string; changes: string; contractValue: string; removeDocument?: string };

  const number = body.number.trim();
  if (!number) throw new Error('number is required');

  const dateText = body.date.trim();
  const date = new Date(`${dateText}T00:00:00Z`);
  if (!DATE_PATTERN.test(dateText) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== dateText) {
    throw new Error('Invalid date: gunakan format YYYY-MM-DD');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(body.changes);
  } catch {
    throw new Error('Invalid changes: kirim sebagai daftar perubahan');
  }
  if (!Array.isArray(parsed) || parsed.some((entry) => typeof entry !== 'string')) throw new Error('Invalid changes: kirim sebagai daftar perubahan');
  const changes = parsed.map((entry: string) => entry.trim()).filter(Boolean);
  if (changes.length === 0) throw new Error('Invalid changes: isi minimal satu perubahan');
  if (changes.length > MAX_CHANGES) throw new Error(`Invalid changes: maksimal ${MAX_CHANGES} perubahan`);
  if (changes.some((entry) => entry.length > 255)) throw new Error('Invalid changes: setiap perubahan maksimal 255 karakter');

  const valueText = body.contractValue.trim();
  if (!AMOUNT_PATTERN.test(valueText)) throw new Error('Invalid contractValue: nilai kontrak berupa angka dengan maksimal 2 angka di belakang koma');
  const contractValue = Number(valueText);
  if (contractValue <= 0) throw new Error('Invalid contractValue: nilai kontrak harus lebih dari 0');
  if (contractValue > MAX_MONEY) throw new Error('Invalid contractValue: nilai kontrak terlalu besar');

  return { number, date, changes, contractValue, removeDocument: body.removeDocument === 'true' };
}

/** Dokumen opsional: PDF, JPG, PNG, atau WEBP (batas ukuran dijaga multer). */
export function validateCostAddendumDocument(file: Express.Multer.File | undefined): CostAddendumDocument | undefined {
  if (!file) return undefined;
  if (!COST_IN_PROOF_TYPES.includes(file.mimetype)) throw new Error('Invalid document: dokumen harus PDF, JPG, PNG, atau WEBP');
  return { originalname: file.originalname, mimetype: file.mimetype, buffer: file.buffer };
}
