import type { FinanceCashBankReportFilters } from '../../usecases/finance/FinanceCashBankReportUseCase.js';
import { FINANCE_TRANSACTION_TYPES, parseDate, pick } from './financeTransaction.js';

/** Periode maksimal satu laporan, agar satu permintaan tetap ringan. */
const MAX_PERIOD_DAYS = 366;

function optionalId(value: unknown, field: string) {
  if (value === undefined || value === '') return undefined;
  if (typeof value !== 'string' || value.length > 36) throw new Error(`Invalid ${field}`);
  return value;
}

export function validateFinanceCashBankReportQuery(query: Record<string, unknown>): FinanceCashBankReportFilters {
  if (typeof query.from !== 'string' || !query.from) throw new Error('from is required');
  if (typeof query.to !== 'string' || !query.to) throw new Error('to is required');
  const from = parseDate(query.from, 'from');
  const to = parseDate(query.to, 'to');
  if (from > to) throw new Error('Invalid period: tanggal awal melewati tanggal akhir');
  if ((to.getTime() - from.getTime()) / 86_400_000 >= MAX_PERIOD_DAYS) throw new Error('Invalid period: maksimal 1 tahun');
  return {
    from,
    to,
    accountId: optionalId(query.accountId, 'accountId'),
    categoryId: optionalId(query.categoryId, 'categoryId'),
    type: pick(query.type, FINANCE_TRANSACTION_TYPES, 'type'),
  };
}
