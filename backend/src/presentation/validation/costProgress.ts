import { validateBody } from '../../infrastructure/utils/RequestValidation.js';
import type { CostProgressInput, CostProgressPhotoFile } from '../../usecases/cost/CostProgressUseCase.js';
import { todayInJakarta } from './costIn.js';

export const COST_PROGRESS_PHOTO_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_PROGRESS_PHOTOS = 5;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const VOLUME_PATTERN = /^\d+(\.\d{1,3})?$/;
const MAX_VOLUME = 999_999_999_999;

/**
 * Body multipart catat progres; semua field berupa teks.
 * Tanggal YYYY-MM-DD dan tidak di masa depan, volume > 0 dengan paling banyak 3 angka di belakang koma.
 */
export function validateCostProgressInput(input: unknown, now = new Date()): CostProgressInput {
  const body = validateBody(input, {
    wbsItemId: { type: 'string', min: 1, max: 36, required: true },
    reportDate: { type: 'string', required: true },
    volume: { type: 'string', max: 30, required: true },
    description: { type: 'string', max: 500, required: true },
  }) as { wbsItemId: string; reportDate: string; volume: string; description: string };

  const date = body.reportDate.trim();
  const parsed = new Date(`${date}T00:00:00Z`);
  if (!DATE_PATTERN.test(date) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new Error('Invalid reportDate: gunakan format YYYY-MM-DD');
  }
  if (date > todayInJakarta(now)) throw new Error('Invalid reportDate: tanggal tidak boleh di masa depan');

  const volumeText = body.volume.trim();
  if (!VOLUME_PATTERN.test(volumeText)) throw new Error('Invalid volume: angka dengan maksimal 3 angka di belakang koma');
  const volume = Number(volumeText);
  if (volume <= 0) throw new Error('Invalid volume: volume harus lebih dari 0');
  if (volume > MAX_VOLUME) throw new Error('Invalid volume: volume terlalu besar');

  const description = body.description.trim();
  if (!description) throw new Error('description is required');

  return { wbsItemId: body.wbsItemId, reportDate: parsed, volume, description };
}

/** 1–5 foto JPG, PNG, atau WEBP (batas 10 MB per file dijaga multer). */
export function validateCostProgressPhotos(files: unknown): CostProgressPhotoFile[] {
  const list = Array.isArray(files) ? (files as Express.Multer.File[]) : [];
  if (list.length === 0) throw new Error('photos is required');
  if (list.length > MAX_PROGRESS_PHOTOS) throw new Error(`Invalid photos: maksimal ${MAX_PROGRESS_PHOTOS} foto`);
  return list.map((file) => {
    if (!COST_PROGRESS_PHOTO_TYPES.includes(file.mimetype)) throw new Error('Invalid photos: foto harus JPG, PNG, atau WEBP');
    return { originalname: file.originalname, mimetype: file.mimetype, buffer: file.buffer };
  });
}
