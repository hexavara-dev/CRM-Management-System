import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import api from "@/lib/api";
import { hasPermission } from "@/lib/permissions";
import { errorMessage } from "@/hooks/use-projects";

/** Transaksi kas & bank (/api/cost/finance/transactions). Uang dikirim sebagai string desimal. */
export type FinanceTransactionType = "INCOME" | "EXPENSE" | "TRANSFER";
export type FinanceTransactionStatus = "PENDING" | "CONFIRMED" | "REJECTED";
export type FinanceTransactionSource = "MANUAL" | "COST_IN" | "COST_OUT";

type Ref = { id: string; code: string; name: string };
type Person = { name: string | null; email: string } | null;

export interface FinanceTransaction {
  id: string;
  number: string;
  type: FinanceTransactionType;
  status: FinanceTransactionStatus;
  source: FinanceTransactionSource;
  transactionDate: string;
  amount: string;
  description: string | null;
  rejectionReason: string | null;
  account: Ref;
  targetAccount: Ref | null;
  category: Ref | null;
  project: { id: string; name: string } | null;
  reference: { source: FinanceTransactionSource; id: string } | null;
  createdBy: Person;
  createdAt: string;
  confirmedBy: Person;
  confirmedAt: string | null;
  canEdit: boolean;
  canDelete: boolean;
  canConfirm: boolean;
}

export interface FinanceTransactionDetail extends FinanceTransaction {
  attachments: { id: string; fileName: string; fileUrl: string; fileType: string; fileSize: number }[];
}

export interface FinanceTransactionFilters {
  page: number;
  limit: number;
  search?: string;
  type?: FinanceTransactionType;
  status?: FinanceTransactionStatus;
  source?: FinanceTransactionSource;
  scope?: "project" | "company";
  accountId?: string;
  categoryId?: string;
  from?: string;
  to?: string;
}

type Total = { total: string; count: number };
export interface FinanceTransactionList {
  data: FinanceTransaction[];
  meta: { total: number; page: number; limit: number; totalPages: number };
  summary: { income: Total; expense: Total; transfer: Total; balance: string };
}

export interface FinanceTransactionInput {
  type: FinanceTransactionType;
  accountId: string;
  targetAccountId?: string | null;
  categoryId?: string | null;
  projectId?: string | null;
  transactionDate: string;
  amount: number;
  description?: string | null;
}

const BASE = "/api/cost/finance/transactions";
const key = (tenantId: string | undefined) => ["finance-transactions", tenantId] as const;

export function useFinanceTransactionList(filters: FinanceTransactionFilters) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...key(user?.tenantId), "list", filters],
    queryFn: async () => (await api.get<FinanceTransactionList>(BASE, { params: filters })).data,
    enabled: Boolean(hasPermission(user, "cost.finance.view")),
    placeholderData: keepPreviousData,
  });
}

export function useFinanceTransaction(id: string | null) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...key(user?.tenantId), "detail", id],
    queryFn: async () => (await api.get<FinanceTransactionDetail>(`${BASE}/${id}`)).data,
    enabled: Boolean(id && hasPermission(user, "cost.finance.view")),
  });
}

/** Simpan, hapus, konfirmasi, dan tolak. Daftar transaksi dan saldo rekening dimuat ulang setelahnya. */
export function useFinanceTransactionMutations() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: key(user?.tenantId) });
    queryClient.invalidateQueries({ queryKey: ["finance-accounts", user?.tenantId] });
    queryClient.invalidateQueries({ queryKey: ["finance-ledger", user?.tenantId] });
  };

  const save = useMutation({
    mutationFn: async ({ id, input, files }: { id?: string; input: FinanceTransactionInput; files: File[] }) => {
      const form = new FormData();
      for (const [field, value] of Object.entries(input)) if (value !== undefined && value !== null) form.append(field, String(value));
      for (const file of files) form.append("attachments", file);
      return (id ? await api.put<FinanceTransactionDetail>(`${BASE}/${id}`, form) : await api.post<FinanceTransactionDetail>(BASE, form)).data;
    },
    onSuccess: (_data, variables) => {
      refresh();
      toast.success(variables.id ? "Transaksi berhasil diperbarui" : "Transaksi berhasil disimpan dan menunggu konfirmasi");
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal menyimpan transaksi.")),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => api.delete(`${BASE}/${id}`),
    onSuccess: () => {
      refresh();
      toast.success("Transaksi berhasil dihapus");
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal menghapus transaksi.")),
  });

  const confirm = useMutation({
    mutationFn: async (id: string) => (await api.post<FinanceTransactionDetail>(`${BASE}/${id}/confirm`)).data,
    onSuccess: () => {
      refresh();
      toast.success("Transaksi dikonfirmasi");
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal mengonfirmasi transaksi.")),
  });

  const reject = useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) => (await api.post<FinanceTransactionDetail>(`${BASE}/${id}/reject`, { reason })).data,
    onSuccess: () => {
      refresh();
      toast.success("Transaksi ditolak");
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal menolak transaksi.")),
  });

  return { save, remove, confirm, reject };
}
