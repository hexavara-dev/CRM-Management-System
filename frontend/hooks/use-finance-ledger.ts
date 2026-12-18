import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import api from "@/lib/api";
import { hasPermission } from "@/lib/permissions";
import type { FinanceTransactionSource, FinanceTransactionStatus, FinanceTransactionType } from "@/hooks/use-finance-transactions";

/** Buku besar satu rekening (/api/cost/finance/ledger). Uang dikirim sebagai string desimal. */
export interface FinanceLedgerFilters {
  accountId: string;
  from: string;
  to: string;
  page: number;
  limit: number;
  type?: FinanceTransactionType;
  status?: FinanceTransactionStatus;
  search?: string;
}

type Named = { id: string; name: string };

export interface FinanceLedgerRow {
  id: string;
  number: string;
  transactionDate: string;
  description: string | null;
  type: FinanceTransactionType;
  status: FinanceTransactionStatus;
  debit: string;
  credit: string;
  /** null untuk transaksi yang belum/tidak dikonfirmasi (tidak memengaruhi saldo). */
  balance: string | null;
  reference: { source: FinanceTransactionSource; id: string } | null;
  project: Named | null;
  category: Named | null;
  counterAccount: Named | null;
}

export interface FinanceLedger {
  account: { id: string; code: string; name: string; accountNumber: string | null; type: string; isActive: boolean };
  summary: { openingBalance: string; totalDebit: string; totalCredit: string; closingBalance: string };
  data: FinanceLedgerRow[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export function useFinanceLedger(filters: FinanceLedgerFilters | null) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["finance-ledger", user?.tenantId, filters],
    queryFn: async () => (await api.get<FinanceLedger>("/api/cost/finance/ledger", { params: filters })).data,
    enabled: Boolean(filters && hasPermission(user, "cost.finance.view")),
    placeholderData: keepPreviousData,
  });
}

/** Semua baris sesuai filter (tanpa pagination) untuk export Excel. */
export async function fetchFinanceLedgerAll(filters: Omit<FinanceLedgerFilters, "page" | "limit">) {
  return (await api.get<FinanceLedger>("/api/cost/finance/ledger", { params: { ...filters, all: true } })).data;
}
