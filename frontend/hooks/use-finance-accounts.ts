import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import api from "@/lib/api";
import { hasPermission } from "@/lib/permissions";
import { errorMessage } from "@/hooks/use-projects";

/** Master rekening kas & bank (/api/cost/finance/accounts). Uang dikirim sebagai string desimal. */
export type FinanceAccountType = "KAS" | "BANK";

export interface FinanceAccount {
  id: string;
  code: string;
  name: string;
  type: FinanceAccountType;
  accountNumber: string | null;
  ownerName: string;
  openingBalance: string;
  currentBalance: string;
  /** Sudah dipakai transaksi: saldo awal terkunci dan rekening tidak bisa dihapus. */
  hasTransactions: boolean;
  isActive: boolean;
  project: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface FinanceAccountFilters {
  page: number;
  limit: number;
  search?: string;
  type?: FinanceAccountType;
  isActive?: boolean;
}

export interface FinanceAccountList {
  data: FinanceAccount[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface FinanceAccountInput {
  code?: string;
  name?: string;
  type?: FinanceAccountType;
  accountNumber?: string | null;
  ownerName?: string;
  openingBalance?: number;
  projectId?: string | null;
  isActive?: boolean;
}

const key = (tenantId: string | undefined) => ["finance-accounts", tenantId] as const;

export function useFinanceAccountList(filters: FinanceAccountFilters) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...key(user?.tenantId), filters],
    queryFn: async () => (await api.get<FinanceAccountList>("/api/cost/finance/accounts", { params: filters })).data,
    enabled: Boolean(hasPermission(user, "cost.finance.view")),
    placeholderData: keepPreviousData,
  });
}

/** Simpan (tambah/ubah), ubah status, dan hapus; daftar rekening dimuat ulang setelahnya. */
export function useFinanceAccountMutations() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: key(user?.tenantId) });

  const save = useMutation({
    mutationFn: async ({ id, ...body }: FinanceAccountInput & { id?: string }) =>
      (id ? await api.put<FinanceAccount>(`/api/cost/finance/accounts/${id}`, body) : await api.post<FinanceAccount>("/api/cost/finance/accounts", body)).data,
    onSuccess: (_data, variables) => {
      refresh();
      toast.success(`Rekening berhasil ${variables.id ? "diperbarui" : "ditambahkan"}`);
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal menyimpan rekening.")),
  });

  const toggle = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => (await api.put<FinanceAccount>(`/api/cost/finance/accounts/${id}`, { isActive })).data,
    onSuccess: (account) => {
      refresh();
      toast.success(`Rekening ${account.isActive ? "diaktifkan" : "dinonaktifkan"}`);
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal mengubah status rekening.")),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => api.delete(`/api/cost/finance/accounts/${id}`),
    onSuccess: () => {
      refresh();
      toast.success("Rekening berhasil dihapus");
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal menghapus rekening.")),
  });

  return { save, toggle, remove };
}
