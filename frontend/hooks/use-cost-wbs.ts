import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import api from "@/lib/api";
import { hasPermission } from "@/lib/permissions";
import type { CostCategoryType } from "@/hooks/use-cost-master";
import { errorMessage } from "@/hooks/use-projects";

/** WBS & RAB proyek konstruksi (/api/cost/projects/:id/wbs). Angka uang dan volume dikirim sebagai string desimal. */
export interface CostWbsRow {
  id: string;
  parentId: string | null;
  code: string;
  level: number;
  isLeaf: boolean;
  description: string;
  volume: string;
  unit: string | null;
  costs: { categoryId: string; unitCost: string; total: string }[];
  total: string;
}

export interface CostWbsCategory {
  id: string;
  name: string;
  costType: CostCategoryType;
  isActive: boolean;
  total: string;
}

export interface CostWbsTree {
  project: { id: string; name: string; budget: string; budgetType: "RAP" | "RAB"; marginPercent: string };
  categories: CostWbsCategory[];
  items: CostWbsRow[];
  summary: {
    totalRab: string;
    budget: string;
    difference: string;
    /** Batas biaya aktual: RAP = total WBS; RAB = total × (100% − margin). */
    costLimit: string;
    /** Margin RAB dalam rupiah; RAP selalu "0.00". */
    marginAmount: string;
    itemCount: number;
    leafCount: number;
    /** Total cost out yang sudah disetujui; null bila tidak diminta. */
    realization: string | null;
    /** Progress proyek (%) dengan 2 desimal; null bila tidak diminta. */
    progress: string | null;
  };
}

export interface CostWbsInput {
  parentId?: string | null;
  description: string;
  volume?: number;
  unit?: string | null;
  costs?: { categoryId: string; unitCost: number }[];
}

export const MAX_WBS_DEPTH = 5;

const key = (tenantId: string | undefined, projectId: string | undefined) => ["cost-wbs", tenantId, projectId] as const;

export function useCostWbs(projectId: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: key(user?.tenantId, projectId),
    queryFn: async () => (await api.get<CostWbsTree>(`/api/cost/projects/${projectId}/wbs`)).data,
    enabled: Boolean(projectId && hasPermission(user, "cost.planning.view")),
    retry: false,
  });
}

/** Setiap perubahan mengembalikan pohon terbaru; cache langsung diganti, lalu detail proyek dimuat ulang. */
export function useCostWbsMutations(projectId: string) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const base = `/api/cost/projects/${projectId}/wbs`;
  const apply = (tree: CostWbsTree) => {
    queryClient.setQueryData(key(user?.tenantId, projectId), tree);
    queryClient.invalidateQueries({ queryKey: ["cost-projects", user?.tenantId] });
  };

  const save = useMutation({
    mutationFn: async ({ id, ...body }: Partial<CostWbsInput> & { id?: string }) =>
      (id ? await api.put<CostWbsTree>(`${base}/${id}`, body) : await api.post<CostWbsTree>(base, body)).data,
    onSuccess: (tree, variables) => {
      apply(tree);
      // id tetap: simpan beruntun (autosave per sel) mengganti toast sebelumnya, tidak menumpuk.
      toast.success(variables.id ? "Perubahan berhasil disimpan" : "Pekerjaan berhasil ditambahkan", { id: "cost-wbs-save" });
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal menyimpan pekerjaan.")),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => (await api.delete<CostWbsTree>(`${base}/${id}`)).data,
    onSuccess: (tree) => {
      apply(tree);
      toast.success("Pekerjaan berhasil dihapus");
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal menghapus pekerjaan.")),
  });

  const move = useMutation({
    mutationFn: async ({ id, direction }: { id: string; direction: "up" | "down" }) =>
      (await api.post<CostWbsTree>(`${base}/${id}/move`, { direction })).data,
    onSuccess: apply,
    onError: (error) => toast.error(errorMessage(error, "Gagal memindahkan pekerjaan.")),
  });

  const reparent = useMutation({
    mutationFn: async ({ id, parentId }: { id: string; parentId: string | null }) =>
      (await api.post<CostWbsTree>(`${base}/${id}/reparent`, { parentId })).data,
    onSuccess: (tree) => {
      apply(tree);
      toast.success("Pekerjaan berhasil dipindahkan");
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal memindahkan pekerjaan.")),
  });

  /** Drag & drop: induk (null = paling atas) dan urutan di antara saudara. */
  const place = useMutation({
    mutationFn: async ({ id, parentId, index }: { id: string; parentId: string | null; index: number }) =>
      (await api.post<CostWbsTree>(`${base}/${id}/place`, { parentId, index })).data,
    onSuccess: apply,
    onError: (error) => toast.error(errorMessage(error, "Gagal memindahkan pekerjaan.")),
  });

  return { save, remove, move, reparent, place };
}
