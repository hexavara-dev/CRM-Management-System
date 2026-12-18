import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import api from "@/lib/api";
import { hasPermission } from "@/lib/permissions";
import type { FinanceTransactionType } from "@/hooks/use-finance-transactions";

/** Laporan Kas & Bank (/api/cost/finance/reports/cash-bank). Uang dikirim sebagai string desimal. */
export interface FinanceCashBankReportFilters {
  from: string;
  to: string;
  accountId?: string;
  categoryId?: string;
  type?: FinanceTransactionType;
}

export interface FinanceCashBankAccountRow {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
  openingBalance: string;
  totalIn: string;
  totalOut: string;
  closingBalance: string;
}

export interface FinanceCashBankCategoryRow {
  id: string | null;
  code: string | null;
  name: string;
  count: number;
  total: string;
}

export interface FinanceCashBankReport {
  summary: { totalIn: string; totalOut: string; net: string };
  accounts: FinanceCashBankAccountRow[];
  accountTotals: Omit<FinanceCashBankAccountRow, "id" | "code" | "name" | "isActive">;
  categories: FinanceCashBankCategoryRow[];
}

export function useFinanceCashBankReport(filters: FinanceCashBankReportFilters | null) {
  const { user } = useAuth();
  return useQuery({
    // Prefix "finance-ledger" agar ikut dimuat ulang setiap transaksi/Cost In/Cost Out berubah.
    queryKey: ["finance-ledger", user?.tenantId, "cash-bank-report", filters],
    queryFn: async () => (await api.get<FinanceCashBankReport>("/api/cost/finance/reports/cash-bank", { params: filters })).data,
    enabled: Boolean(filters && hasPermission(user, "cost.finance.view")),
    placeholderData: keepPreviousData,
  });
}
