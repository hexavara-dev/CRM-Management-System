import { validateBody } from '../../infrastructure/utils/RequestValidation.js';
import type { CostScheduleItemInput } from '../../usecases/cost/CostScheduleUseCase.js';

const MAX_ITEMS = 2000;
const MAX_WEEKS = 1000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function parseWeek(entry: unknown) {
  const { weekStart, percent } = validateBody(entry, {
    weekStart: { type: 'string', required: true },
    percent: { type: 'number', min: 0, max: 100, required: true },
  }) as { weekStart: string; percent: number };
  const date = new Date(`${weekStart}T00:00:00Z`);
  if (!DATE_PATTERN.test(weekStart) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== weekStart) {
    throw new Error('Invalid weekStart: gunakan format YYYY-MM-DD');
  }
  if (Math.abs(percent * 100 - Math.round(percent * 100)) > 1e-6) throw new Error('Invalid percent: maksimal 2 angka di belakang koma');
  return { weekStart, percent };
}

/** Body simpan jadwal: hanya pekerjaan yang berubah, masing-masing dengan seluruh minggunya. */
export function validateCostSchedule(input: unknown): CostScheduleItemInput[] {
  const body = validateBody(input, { items: { type: 'array', required: true } }) as { items: unknown[] };
  if (body.items.length > MAX_ITEMS) throw new Error(`items must be at most ${MAX_ITEMS} entries`);
  const items = body.items.map((entry) => {
    const item = validateBody(entry, {
      wbsItemId: { type: 'string', min: 1, max: 36, required: true },
      weeks: { type: 'array', required: true },
    }) as { wbsItemId: string; weeks: unknown[] };
    if (item.weeks.length > MAX_WEEKS) throw new Error(`weeks must be at most ${MAX_WEEKS} entries`);
    const weeks = item.weeks.map(parseWeek);
    if (new Set(weeks.map((week) => week.weekStart)).size !== weeks.length) throw new Error('Invalid weeks: minggu tidak boleh ganda');
    return { wbsItemId: item.wbsItemId, weeks };
  });
  if (new Set(items.map((item) => item.wbsItemId)).size !== items.length) throw new Error('Invalid items: pekerjaan tidak boleh ganda');
  return items;
}
