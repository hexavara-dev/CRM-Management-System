import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import api from "@/lib/api";
import { hasPermission } from "@/lib/permissions";
import type { CostProjectStatus } from "@/hooks/use-cost-projects";

/** Ringkasan Cost Management (/api/cost/dashboard). Angka berupa string desimal. */
export interface CostDashboard {
  period: { month: string | null; year: number };
  summary: {
    budget: string;
    realization: string;
    request: string;
    requestCount: number;
    difference: string;
    differencePercent: string;
    /** null bila user tidak punya akses Finance. */
    financeBalance: string | null;
  };
  categories: { id: string; name: string; amount: string; percent: string }[];
  topProjects: { id: string; name: string; amount: string; budget: string; remainingBudget: string }[];
  progress: { id: string; name: string; completedItems: number; itemCount: number; percent: string }[];
  trend: { month: number; amount: string }[];
  statusCounts: { status: CostProjectStatus; count: number }[];
  projectCount: number;
}

/** month: YYYY-MM atau null (semua periode); year: tahun grafik tren. */
export function useCostDashboard(month: string | null, year: number) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["cost-dashboard", user?.tenantId, month, year],
    queryFn: async () => (await api.get<CostDashboard>("/api/cost/dashboard", { params: { month: month ?? "all", year } })).data,
    enabled: Boolean(hasPermission(user, "cost.projects.view")),
    retry: false,
  });
}
