import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import api from "@/lib/api";
import { hasPermission } from "@/lib/permissions";
import { errorMessage } from "@/hooks/use-projects";

/** Pengeluaran proyek dan persetujuannya (/api/cost/projects/:id/cost-out, /api/cost/approvals). Angka berupa string desimal. */
export type CostOutStatus = "PENDING" | "IN_REVIEW" | "APPROVED" | "REJECTED";

export const COST_OUT_STATUS_LABEL: Record<CostOutStatus, string> = {
  PENDING: "Need Approval",
  IN_REVIEW: "In Review",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

type UserRef = { id: string; name: string | null } | null;
type FileRef = { fileName: string | null; fileUrl: string; fileType: string | null };

export interface CostOutRow {
  id: string;
  activityName: string;
  transactionDate: string;
  totalAmount: string;
  status: CostOutStatus;
  createdAt: string;
  /** null = pengeluaran umum proyek tanpa pekerjaan WBS. */
  wbsItem: { id: string; code: string | null; description: string } | null;
  /** null = tanpa vendor/supplier. */
  vendor: { id: string; name: string } | null;
  submittedBy: UserRef;
  itemCount: number;
  /** Item pertama untuk ringkasan kartu pengajuan. */
  firstItem: { description: string; category: string; unitCost: string; quantity: string } | null;
}

export interface CostOutDetail extends CostOutRow {
  nota: FileRef;
  paymentProof: FileRef | null;
  /** Pengeluaran Finance hasil persetujuan; null untuk pengajuan lama atau yang belum disetujui. */
  financeTransaction: { id: string; number: string; account: { id: string; code: string; name: string }; category: { id: string; name: string } | null } | null;
  reviewedBy: UserRef;
  reviewedAt: string | null;
  rejectionReason: string | null;
  items: { id: string; category: { id: string; name: string; costType: string }; description: string; unitCost: string; quantity: string; total: string }[];
  canDelete: boolean;
  /** Pengaju boleh mengubah selama Menunggu atau Ditolak; Disetujui terkunci. */
  canEdit: boolean;
  canReview: boolean;
}

export interface CostOutSummary {
  budget: string;
  totalRab: string;
  /** Batas biaya aktual: RAP = total WBS; RAB = total setelah margin. */
  costLimit: string;
  /** Batas biaya dikurangi pengeluaran disetujui dan yang masih menunggu (peringatan saja). */
  availableCostLimit: string;
  approved: string;
  pending: string;
  pendingCount: number;
  rejectedCount: number;
  remainingBudget: string;
  availableBudget: string;
}

export interface CostOutList {
  project: { id: string; name: string };
  costOuts: CostOutRow[];
  summary: CostOutSummary;
}

export interface CostOutOptions {
  wbsItems: { id: string; code: string; description: string; total: string }[];
  vendors: { id: string; name: string }[];
  categories: { id: string; name: string; costType: string }[];
  descriptions: string[];
}

export interface CostApprovalQueue {
  costOuts: (CostOutRow & { project: { id: string; name: string } })[];
  summary: { count: number; totalAmount: string };
}

export interface CostOutInput {
  wbsItemId: string;
  vendorId: string;
  activityName: string;
  transactionDate: string;
  items: { categoryId: string; description: string; unitCost: number; quantity: number }[];
  /** Wajib saat ajukan; saat ubah boleh null (nota lama dipakai). */
  nota: File | null;
}

const costOutForm = ({ nota, items, ...fields }: CostOutInput) => {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  form.append("items", JSON.stringify(items));
  if (nota) form.append("nota", nota);
  return form;
};

const listKey = (tenantId: string | undefined, projectId: string | undefined) => ["cost-out", tenantId, projectId] as const;
const detailKey = (tenantId: string | undefined, projectId: string | undefined, id: string | undefined) => ["cost-out-detail", tenantId, projectId, id] as const;
const approvalsKey = (tenantId: string | undefined) => ["cost-approvals", tenantId] as const;

/** Ringkasan selalu dari semua status; filter hanya memengaruhi daftar. */
export function useCostOuts(projectId: string | undefined, status?: CostOutStatus) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...listKey(user?.tenantId, projectId), status ?? "ALL"],
    queryFn: async () => (await api.get<CostOutList>(`/api/cost/projects/${projectId}/cost-out`, { params: status ? { status } : {} })).data,
    enabled: Boolean(projectId && hasPermission(user, "cost.out.view")),
    // Saat filter berganti, tampilkan data sebelumnya sampai data baru datang.
    placeholderData: (previous) => previous,
    retry: false,
  });
}

export function useCostOutOptions(projectId: string | undefined, enabled: boolean) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["cost-out-options", user?.tenantId, projectId],
    queryFn: async () => (await api.get<CostOutOptions>(`/api/cost/projects/${projectId}/cost-out/options`)).data,
    enabled: Boolean(enabled && projectId && hasPermission(user, "cost.out.create")),
    retry: false,
  });
}

export function useCostOutDetail(projectId: string | undefined, id: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: detailKey(user?.tenantId, projectId, id),
    queryFn: async () => (await api.get<CostOutDetail>(`/api/cost/projects/${projectId}/cost-out/${id}`)).data,
    enabled: Boolean(projectId && id && hasPermission(user, "cost.out.view")),
    retry: false,
  });
}

export function useCostApprovals() {
  const { user } = useAuth();
  return useQuery({
    queryKey: approvalsKey(user?.tenantId),
    queryFn: async () => (await api.get<CostApprovalQueue>("/api/cost/approvals")).data,
    enabled: Boolean(hasPermission(user, "cost.out.approve")),
    retry: false,
  });
}

/** Setiap aksi memuat ulang daftar proyek, antrean persetujuan, dan menyimpan detail terbaru. */
export function useCostOutMutations(projectId: string) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const base = `/api/cost/projects/${projectId}/cost-out`;
  const refresh = (detail?: CostOutDetail) => {
    if (detail) queryClient.setQueryData(detailKey(user?.tenantId, projectId, detail.id), detail);
    queryClient.invalidateQueries({ queryKey: listKey(user?.tenantId, projectId) });
    queryClient.invalidateQueries({ queryKey: approvalsKey(user?.tenantId) });
    queryClient.invalidateQueries({ queryKey: ["finance-transactions"] });
    queryClient.invalidateQueries({ queryKey: ["finance-ledger"] });
    queryClient.invalidateQueries({ queryKey: ["finance-accounts"] });
  };
  const failed = (fallback: string) => (error: unknown) => {
    toast.error(errorMessage(error, fallback));
    // Status bisa sudah diubah orang lain; tampilkan data terbaru.
    queryClient.invalidateQueries({ queryKey: ["cost-out-detail", user?.tenantId, projectId] });
    refresh();
  };

  const create = useMutation({
    mutationFn: async (input: CostOutInput) => (await api.post<CostOutDetail>(base, costOutForm(input))).data,
    onSuccess: (detail) => {
      refresh(detail);
      toast.success("Pengeluaran berhasil diajukan");
    },
    onError: failed("Gagal mengajukan pengeluaran."),
  });

  /** Catat tanpa pengajuan: langsung Disetujui dan tercatat sebagai pengeluaran Finance. */
  const record = useMutation({
    mutationFn: async ({ proof, accountId, categoryId, paymentDate, ...input }: CostOutInput & { proof: File; accountId: string; categoryId: string; paymentDate: string }) => {
      const form = costOutForm(input);
      form.append("accountId", accountId);
      form.append("categoryId", categoryId);
      form.append("paymentDate", paymentDate);
      form.append("paymentProof", proof);
      return (await api.post<CostOutDetail>(`${base}/record`, form)).data;
    },
    onSuccess: (detail) => {
      refresh(detail);
      toast.success("Pengeluaran berhasil dicatat");
    },
    onError: failed("Gagal mencatat pengeluaran."),
  });

  const update = useMutation({
    mutationFn: async ({ id, ...input }: CostOutInput & { id: string }) => (await api.put<CostOutDetail>(`${base}/${id}`, costOutForm(input))).data,
    onSuccess: (detail) => {
      refresh(detail);
      toast.success("Pengajuan berhasil diperbarui");
    },
    onError: failed("Gagal memperbarui pengajuan."),
  });

  const process = useMutation({
    mutationFn: async (id: string) => (await api.post<CostOutDetail>(`${base}/${id}/process`)).data,
    onSuccess: (detail) => {
      refresh(detail);
      toast.success("Pengeluaran ditandai sedang diproses");
    },
    onError: failed("Gagal memproses pengeluaran."),
  });

  const approve = useMutation({
    mutationFn: async ({ id, proof, accountId, categoryId, paymentDate }: { id: string; proof: File; accountId: string; categoryId: string; paymentDate: string }) => {
      const form = new FormData();
      form.append("accountId", accountId);
      form.append("categoryId", categoryId);
      form.append("paymentDate", paymentDate);
      form.append("paymentProof", proof);
      return (await api.post<CostOutDetail>(`${base}/${id}/approve`, form)).data;
    },
    onSuccess: (detail) => {
      refresh(detail);
      toast.success("Pengeluaran disetujui");
    },
    onError: failed("Gagal menyetujui pengeluaran."),
  });

  const reject = useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) => (await api.post<CostOutDetail>(`${base}/${id}/reject`, { reason })).data,
    onSuccess: (detail) => {
      refresh(detail);
      toast.success("Pengeluaran ditolak");
    },
    onError: failed("Gagal menolak pengeluaran."),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => (await api.delete(`${base}/${id}`)).data,
    onSuccess: () => {
      refresh();
      toast.success("Pengajuan berhasil dihapus");
    },
    onError: failed("Gagal menghapus pengajuan."),
  });

  return { create, record, update, process, approve, reject, remove };
}
