import type { CostDashboardFilters } from '../../usecases/cost/CostDashboardUseCase.js';

const MONTH_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** ?month=YYYY-MM (kosong / "all" = semua periode) & ?year=YYYY (default tahun berjalan). */
export function validateCostDashboardQuery(query: Record<string, unknown>, now = new Date()): CostDashboardFilters {
  const rawMonth = typeof query.month === 'string' ? query.month.trim() : '';
  if (rawMonth && rawMonth !== 'all' && !MONTH_PATTERN.test(rawMonth)) throw new Error('Invalid month: gunakan format YYYY-MM');
  const rawYear = typeof query.year === 'string' ? query.year.trim() : '';
  const year = rawYear ? Number(rawYear) : now.getUTCFullYear();
  if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new Error('Invalid year: tahun tidak valid');
  return { month: rawMonth && rawMonth !== 'all' ? rawMonth : null, year };
}
