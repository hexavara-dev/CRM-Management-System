import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import api from "@/lib/api";

/** Anggaran vs aktual: angka berupa string desimal. `rab` = nilai WBS (RAB/RAP), `limit` = batas biaya aktual
 * (RAB dipotong margin). Sisa/pemakaian/overBudget dihitung terhadap `limit`; usage null bila limit 0. */
export interface CostComparison {
  rab: string;
  limit: string;
  actual: string;
  pending: string;
  remaining: string;
  usage: string | null;
  overBudget: boolean;
}

export interface CostReportOverview {
  project: { id: string; name: string; budgetType: "RAP" | "RAB"; marginPercent: string };
  summary: CostComparison & { budget: string; adendum: string; contractValue: string; costIn: string; progress: string };
  categories: (CostComparison & { id: string; name: string; costType: string })[];
  items: (CostComparison & {
    id: string;
    parentId: string | null;
    code: string;
    level: number;
    isLeaf: boolean;
    description: string;
    volume: string;
    unit: string | null;
    progress: string | null;
  })[];
}

export interface CostReportItemDetail {
  item: CostComparison & { id: string; code: string; description: string; volume: string; unit: string | null };
  categories: (CostComparison & { id: string; name: string })[];
  costOuts: { id: string; activityName: string; transactionDate: string; vendorName: string; totalAmount: string; notaFileUrl: string }[];
}

const canView = (permissions: string[] | undefined) => Boolean(permissions?.includes("cost.report.view"));

export function useCostReport(projectId: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["cost-report", user?.tenantId, projectId],
    queryFn: async () => (await api.get<CostReportOverview>(`/api/cost/projects/${projectId}/report`)).data,
    enabled: Boolean(projectId) && canView(user?.permissions),
    retry: false,
  });
}

export function useCostReportItem(projectId: string | undefined, wbsItemId: string | null) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["cost-report", user?.tenantId, projectId, "wbs", wbsItemId],
    queryFn: async () => (await api.get<CostReportItemDetail>(`/api/cost/projects/${projectId}/report/wbs/${wbsItemId}`)).data,
    enabled: Boolean(projectId && wbsItemId) && canView(user?.permissions),
    retry: false,
  });
}
