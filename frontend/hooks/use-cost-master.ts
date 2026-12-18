import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import api from "@/lib/api";
import { hasPermission } from "@/lib/permissions";
import { errorMessage } from "@/hooks/use-projects";

/** Master data Cost Management (penggabungan CBS). Nilai sama dengan path API /api/cost/master/:kind. */
export type CostMasterKind = "categories" | "vendors" | "item-descriptions";
export type CostCategoryType = "PER_ITEM" | "BORONGAN";

export const COST_CATEGORY_TYPE_LABEL: Record<CostCategoryType, string> = {
  PER_ITEM: "Per Item",
  BORONGAN: "Borongan",
};

interface Base {
  id: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}
export interface CostCategory extends Base {
  name: string;
  costType: CostCategoryType;
  description: string | null;
}
export interface CostVendor extends Base {
  name: string;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
}
export interface CostItemDescription extends Base {
  description: string;
}
export type CostMasterRow<K extends CostMasterKind> = K extends "categories"
  ? CostCategory
  : K extends "vendors"
    ? CostVendor
    : CostItemDescription;

export interface CostMasterFilters {
  page: number;
  limit: number;
  search?: string;
  isActive?: boolean;
  costType?: CostCategoryType;
}

export interface CostMasterList<K extends CostMasterKind> {
  data: CostMasterRow<K>[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

const LABEL: Record<CostMasterKind, string> = {
  categories: "Kategori CBS",
  vendors: "Vendor",
  "item-descriptions": "Deskripsi item biaya",
};

/** Cache per company dan per jenis, agar data company lain tidak terbawa saat berganti company. */
const key = (tenantId: string | undefined, kind: CostMasterKind) => ["cost-master", tenantId, kind] as const;

export function useCostMasterList<K extends CostMasterKind>(kind: K, filters: CostMasterFilters) {
  const { user } = useAuth();
  const enabled = Boolean(hasPermission(user, "cost.master.view"));
  return useQuery({
    queryKey: [...key(user?.tenantId, kind), filters],
    queryFn: async () => (await api.get<CostMasterList<K>>(`/api/cost/master/${kind}`, { params: filters })).data,
    enabled,
    placeholderData: keepPreviousData,
  });
}

/** Simpan (tambah atau ubah) dan hapus; daftar jenis yang sama dimuat ulang setelahnya. */
export function useCostMasterMutations(kind: CostMasterKind) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: key(user?.tenantId, kind) });
  const label = LABEL[kind];

  const save = useMutation({
    mutationFn: async ({ id, ...body }: Record<string, unknown> & { id?: string }) =>
      id ? api.put(`/api/cost/master/${kind}/${id}`, body) : api.post(`/api/cost/master/${kind}`, body),
    onSuccess: (_data, variables) => {
      refresh();
      toast.success(`${label} berhasil ${variables.id ? "diperbarui" : "ditambahkan"}`);
    },
    onError: (error) => toast.error(errorMessage(error, `Gagal menyimpan ${label.toLowerCase()}.`)),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => api.delete(`/api/cost/master/${kind}/${id}`),
    onSuccess: () => {
      refresh();
      toast.success(`${label} berhasil dihapus`);
    },
    onError: (error) => toast.error(errorMessage(error, `Gagal menghapus ${label.toLowerCase()}.`)),
  });

  return { save, remove };
}
