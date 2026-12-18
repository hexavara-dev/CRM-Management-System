import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import api from "@/lib/api";
import { hasPermission } from "@/lib/permissions";
import type { CostTerminPaymentStatus } from "@/hooks/use-cost-in";
import { errorMessage } from "@/hooks/use-projects";

/** Termin, adendum, dan alokasi volume (/api/cost/projects/:id/termins). Angka dikirim sebagai string desimal. */
export type CostTerminCategory = "TERMIN" | "ADENDUM";

export const COST_TERMIN_CATEGORY_LABEL: Record<CostTerminCategory, string> = { TERMIN: "Termin", ADENDUM: "Adendum" };

export interface CostTerminRow {
  id: string;
  category: CostTerminCategory;
  number: number;
  label: string;
  description: string | null;
  nominal: string;
  progressPercent: string | null;
  plannedValue: string;
  /** Pemasukan yang sudah masuk ke termin ini (tahap Cost In). */
  received: string;
  status: CostTerminPaymentStatus;
  allocations: { wbsItemId: string; volume: string }[];
}

export interface CostTerminLeaf {
  id: string;
  code: string;
  description: string;
  volume: string;
  unit: string | null;
  total: string;
  allocated: string;
  remaining: string;
}

export interface CostTerminOverview {
  project: { id: string; name: string; budget: string; isTerminByProgress: boolean };
  termins: CostTerminRow[];
  leaves: CostTerminLeaf[];
  summary: {
    budget: string;
    totalTermin: string;
    totalAdendum: string;
    contractValue: string;
    terminDifference: string;
    unallocatedItems: number;
  };
}

export interface CostTerminInput {
  category?: CostTerminCategory;
  description: string | null;
  nominal: number;
  progressPercent?: number | null;
}

const key = (tenantId: string | undefined, projectId: string | undefined) => ["cost-termins", tenantId, projectId] as const;

export function useCostTermins(projectId: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: key(user?.tenantId, projectId),
    queryFn: async () => (await api.get<CostTerminOverview>(`/api/cost/projects/${projectId}/termins`)).data,
    enabled: Boolean(projectId && hasPermission(user, "cost.planning.view")),
    retry: false,
  });
}

/** Setiap perubahan mengembalikan data terbaru; cache termin diganti dan WBS dimuat ulang (aturan volume ikut berubah). */
export function useCostTerminMutations(projectId: string) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const base = `/api/cost/projects/${projectId}/termins`;
  const apply = (overview: CostTerminOverview) => {
    queryClient.setQueryData(key(user?.tenantId, projectId), overview);
    queryClient.invalidateQueries({ queryKey: ["cost-wbs", user?.tenantId, projectId] });
  };

  const save = useMutation({
    mutationFn: async ({ id, category, ...body }: CostTerminInput & { id?: string }) =>
      (id ? await api.put<CostTerminOverview>(`${base}/${id}`, body) : await api.post<CostTerminOverview>(base, { category, ...body })).data,
    onSuccess: (overview, variables) => {
      apply(overview);
      toast.success(`${COST_TERMIN_CATEGORY_LABEL[variables.category ?? "TERMIN"]} berhasil ${variables.id ? "diperbarui" : "ditambahkan"}`);
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal menyimpan termin.")),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => (await api.delete<CostTerminOverview>(`${base}/${id}`)).data,
    onSuccess: (overview) => {
      apply(overview);
      toast.success("Termin berhasil dihapus");
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal menghapus termin.")),
  });

  const allocate = useMutation({
    mutationFn: async ({ id, allocations }: { id: string; allocations: { wbsItemId: string; volume: number }[] }) =>
      (await api.put<CostTerminOverview>(`${base}/${id}/allocations`, { allocations })).data,
    onSuccess: (overview) => {
      apply(overview);
      toast.success("Alokasi volume berhasil disimpan");
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal menyimpan alokasi volume.")),
  });

  return { save, remove, allocate };
}
