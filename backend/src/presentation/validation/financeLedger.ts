import { parsePagination, parseSearch } from '../../infrastructure/utils/RequestValidation.js';
import type { FinanceLedgerFilters } from '../../usecases/finance/FinanceLedgerUseCase.js';
import { FINANCE_TRANSACTION_STATUSES, FINANCE_TRANSACTION_TYPES, parseDate, pick } from './financeTransaction.js';

/** Periode maksimal satu buku besar, agar satu permintaan tetap ringan. */
const MAX_PERIOD_DAYS = 366;

export function validateFinanceLedgerQuery(query: Record<string, unknown>): FinanceLedgerFilters {
  const { page, limit } = parsePagination(query, 20);
  const accountId = typeof query.accountId === 'string' ? query.accountId.trim() : '';
  if (!accountId) throw new Error('accountId is required');
  if (accountId.length > 36) throw new Error('Invalid accountId');
  if (typeof query.from !== 'string' || !query.from) throw new Error('from is required');
  if (typeof query.to !== 'string' || !query.to) throw new Error('to is required');
  const from = parseDate(query.from, 'from');
  const to = parseDate(query.to, 'to');
  if (from > to) throw new Error('Invalid period: tanggal awal melewati tanggal akhir');
  if ((to.getTime() - from.getTime()) / 86_400_000 >= MAX_PERIOD_DAYS) throw new Error('Invalid period: maksimal 1 tahun');
  return {
    accountId,
    from,
    to,
    page,
    limit,
    all: query.all === 'true',
    type: pick(query.type, FINANCE_TRANSACTION_TYPES, 'type'),
    status: pick(query.status, FINANCE_TRANSACTION_STATUSES, 'status'),
    search: parseSearch(query),
  };
}
