import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import api from "@/lib/api";
import { hasPermission } from "@/lib/permissions";
import type { CostTerminCategory } from "@/hooks/use-cost-termins";
import { errorMessage } from "@/hooks/use-projects";

/** Pemasukan proyek dan status pembayaran termin (/api/cost/projects/:id/cost-in). Angka berupa string desimal. */
export type CostTerminPaymentStatus = "PAID" | "PARTIAL" | "UNPAID";

export const COST_PAYMENT_STATUS_LABEL: Record<CostTerminPaymentStatus, string> = {
  PAID: "Lunas",
  PARTIAL: "Sebagian",
  UNPAID: "Belum dibayar",
};

export interface CostInTerminStatus {
  id: string;
  category: CostTerminCategory;
  number: number;
  label: string;
  nominal: string;
  received: string;
  remaining: string;
  status: CostTerminPaymentStatus;
}

export interface CostInRow {
  id: string;
  category: CostTerminCategory;
  transactionDate: string;
  description: string;
  amount: string;
  proofFileName: string;
  proofFileUrl: string;
  proofFileType: string;
  createdAt: string;
  createdBy: { id: string; name: string | null } | null;
  /** Penerimaan Finance hasil pemasukan ini; null untuk pemasukan lama sebelum modul Finance. */
  financeTransaction: { id: string; number: string; account: { id: string; code: string; name: string } } | null;
  allocations: { terminId: string; label: string; amount: string }[];
}

export interface CostInOverview {
  /** isTerminByProgress: pemasukan terikat termin; false = flexible langsung ke proyek. */
  project: { id: string; name: string; budget: string; isTerminByProgress: boolean };
  termins: CostInTerminStatus[];
  costIns: CostInRow[];
  summary: {
    contractValue: string;
    totalReceived: string;
    outstanding: Record<CostTerminCategory, string>;
    paidTermins: number;
    terminCount: number;
  };
}

/** terminId null untuk proyek flexible. proof wajib saat catat, opsional saat ubah. */
export interface CostInInput {
  terminId: string | null;
  transactionDate: string;
  description: string;
  amount: string;
  /** Rekening kas/bank penerima. */
  accountId: string;
  proof: File | null;
}

const costInForm = ({ proof, terminId, ...fields }: CostInInput) => {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  if (terminId) form.append("terminId", terminId);
  if (proof) form.append("proof", proof);
  return form;
};

const key = (tenantId: string | undefined, projectId: string | undefined) => ["cost-in", tenantId, projectId] as const;

export function useCostIn(projectId: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: key(user?.tenantId, projectId),
    queryFn: async () => (await api.get<CostInOverview>(`/api/cost/projects/${projectId}/cost-in`)).data,
    enabled: Boolean(projectId && hasPermission(user, "cost.in.view")),
    retry: false,
  });
}

/** Catat, ubah, dan hapus mengembalikan data terbaru; halaman Termin dimuat ulang karena kolom diterima/status berubah. */
export function useCostInMutations(projectId: string) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const base = `/api/cost/projects/${projectId}/cost-in`;
  const apply = (overview: CostInOverview) => {
    queryClient.setQueryData(key(user?.tenantId, projectId), overview);
    queryClient.invalidateQueries({ queryKey: ["cost-termins", user?.tenantId, projectId] });
    queryClient.invalidateQueries({ queryKey: ["finance-transactions"] });
    queryClient.invalidateQueries({ queryKey: ["finance-ledger"] });
    queryClient.invalidateQueries({ queryKey: ["finance-accounts"] });
  };

  const create = useMutation({
    mutationFn: async (input: CostInInput) => (await api.post<CostInOverview>(base, costInForm(input))).data,
    onSuccess: (overview) => {
      apply(overview);
      toast.success("Pemasukan berhasil dicatat");
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal mencatat pemasukan.")),
  });

  const update = useMutation({
    mutationFn: async ({ id, ...input }: CostInInput & { id: string }) => (await api.put<CostInOverview>(`${base}/${id}`, costInForm(input))).data,
    onSuccess: (overview) => {
      apply(overview);
      toast.success("Pemasukan berhasil diperbarui");
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal memperbarui pemasukan.")),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => (await api.delete<CostInOverview>(`${base}/${id}`)).data,
    onSuccess: (overview) => {
      apply(overview);
      toast.success("Pemasukan berhasil dihapus");
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal menghapus pemasukan.")),
  });

  return { create, update, remove };
}
