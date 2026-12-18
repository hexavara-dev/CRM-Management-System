import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import api from "@/lib/api";
import { hasPermission } from "@/lib/permissions";
import { errorMessage } from "@/hooks/use-projects";

/** Master kategori pengeluaran (/api/cost/finance/expense-categories). */
export interface FinanceExpenseCategory {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FinanceExpenseCategoryFilters {
  page: number;
  limit: number;
  search?: string;
  isActive?: boolean;
}

export interface FinanceExpenseCategoryList {
  data: FinanceExpenseCategory[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface FinanceExpenseCategoryInput {
  code?: string;
  name?: string;
  description?: string | null;
  isActive?: boolean;
}

const BASE = "/api/cost/finance/expense-categories";
const key = (tenantId: string | undefined) => ["finance-expense-categories", tenantId] as const;

export function useFinanceExpenseCategoryList(filters: FinanceExpenseCategoryFilters) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...key(user?.tenantId), filters],
    queryFn: async () => (await api.get<FinanceExpenseCategoryList>(BASE, { params: filters })).data,
    enabled: Boolean(hasPermission(user, "cost.finance.view")),
    placeholderData: keepPreviousData,
  });
}

/** Simpan (tambah/ubah), ubah status, dan hapus; daftar kategori dimuat ulang setelahnya. */
export function useFinanceExpenseCategoryMutations() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: key(user?.tenantId) });

  const save = useMutation({
    mutationFn: async ({ id, ...body }: FinanceExpenseCategoryInput & { id?: string }) =>
      (id ? await api.put<FinanceExpenseCategory>(`${BASE}/${id}`, body) : await api.post<FinanceExpenseCategory>(BASE, body)).data,
    onSuccess: (_data, variables) => {
      refresh();
      toast.success(`Kategori berhasil ${variables.id ? "diperbarui" : "ditambahkan"}`);
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal menyimpan kategori.")),
  });

  const toggle = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => (await api.put<FinanceExpenseCategory>(`${BASE}/${id}`, { isActive })).data,
    onSuccess: (category) => {
      refresh();
      toast.success(`Kategori ${category.isActive ? "diaktifkan" : "dinonaktifkan"}`);
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal mengubah status kategori.")),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => api.delete(`${BASE}/${id}`),
    onSuccess: () => {
      refresh();
      toast.success("Kategori berhasil dihapus");
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal menghapus kategori.")),
  });

  return { save, toggle, remove };
}
