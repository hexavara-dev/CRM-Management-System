import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import api from "@/lib/api";
import { hasPermission } from "@/lib/permissions";

/** Laporan Laba Rugi (/api/cost/finance/reports/profit-loss). Uang sebagai string desimal, persen sebagai angka. */
export interface FinanceProfitLossFilters {
  from: string;
  to: string;
  salesId?: string;
  customerId?: string;
  accountId?: string;
}

type Total = { total: string; count: number };

export interface FinanceProfitLossIncomeRow extends Total {
  key: "deal-payments" | "other-income";
  name: string;
  percent: number;
}

export interface FinanceProfitLossExpenseRow extends Total {
  categoryId: string | null;
  code: string | null;
  name: string;
  percent: number;
}

export interface FinanceProfitLossReport {
  summary: {
    income: Total;
    expense: Total;
    net: string;
    margin: number;
    incomePercent: number;
    expensePercent: number;
    netPercent: number;
  };
  income: FinanceProfitLossIncomeRow[];
  expense: FinanceProfitLossExpenseRow[];
  options: { sales: { id: string; name: string }[]; customers: { id: string; name: string }[] };
}

export function useFinanceProfitLossReport(filters: FinanceProfitLossFilters) {
  const { user } = useAuth();
  return useQuery({
    // Prefix "finance-ledger" agar ikut dimuat ulang setiap transaksi/Cost In/Cost Out berubah.
    queryKey: ["finance-ledger", user?.tenantId, "profit-loss-report", filters],
    queryFn: async () => (await api.get<FinanceProfitLossReport>("/api/cost/finance/reports/profit-loss", { params: filters })).data,
    enabled: Boolean(hasPermission(user, "cost.finance.view")),
    placeholderData: keepPreviousData,
  });
}
