import { invalidateDealData } from "@/hooks/use-create-deal";
import { useAuth } from "@/components/auth/auth-provider";
import api from "@/lib/api";
import { apiErrorMessage } from "@/lib/api-error";
import type { DealLostRequest, DealLostRequestStatus } from "@/types/deal";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

export type LostDealListParams = {
  page: number;
  limit: number;
  status?: DealLostRequestStatus;
  search?: string;
  reason?: string;
  requestedById?: string;
  from?: string;
  to?: string;
};

type PublicUser = { id: string; name?: string | null; email: string };

export type LostDealRow = DealLostRequest & {
  deal: {
    id: string;
    refCode?: string | null;
    amount?: number | null;
    expectedAmount?: number | null;
    customer?: { id: string; firstName: string; lastName?: string | null; phoneNumber?: string | null } | null;
    assignedUser?: PublicUser | null;
    stage?: { id: string; name: string; color?: string | null } | null;
    unit?: { id: string; code: string; name?: string | null; variant?: { product?: { id: string; name: string } | null } | null } | null;
  } | null;
};

export type LostDealListResponse = {
  data: LostDealRow[];
  total: number;
  page: number;
  limit: number;
  summary: { pending: number; approved: number; rejected: number; lostValue: number };
  reasons: string[];
};

/** Daftar pengajuan Lost Deal dalam tenant + aksi verifikasi dari halaman Lost Deals. */
export function useDealLostRequests(params: LostDealListParams) {
  const client = useQueryClient();
  const { user } = useAuth();
  const list = useQuery({
    // Tenant masuk key agar cache tidak terbawa saat ganti akun.
    queryKey: ["deal-lost-requests-list", user?.tenantId, params],
    queryFn: async () => (await api.get<LostDealListResponse>("/api/deal-lost-requests", { params })).data,
    enabled: !!user,
    placeholderData: keepPreviousData,
  });

  const review = useMutation({
    mutationFn: async (data: { dealId: string; requestId: string; decision: "approve" | "reject"; reviewNotes?: string }) =>
      (await api.post(`/api/deal/${data.dealId}/lost-requests/${data.requestId}/${data.decision}`, { reviewNotes: data.reviewNotes || null })).data,
    onSuccess: (_, data) => {
      client.invalidateQueries({ queryKey: ["deal-lost-requests-list"] });
      client.invalidateQueries({ queryKey: ["deal-lost-requests", data.dealId] });
      client.invalidateQueries({ queryKey: ["deal", data.dealId] });
      client.invalidateQueries({ queryKey: ["deal-history", data.dealId] });
      client.invalidateQueries({ queryKey: ["lead-archive"] });
      invalidateDealData(client);
      toast.success(data.decision === "approve" ? "Pengajuan Lost disetujui." : "Pengajuan Lost ditolak.");
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Gagal memverifikasi Lost Deal.")),
  });

  return {
    data: list.data,
    isLoading: list.isLoading,
    isFetching: list.isFetching,
    isError: list.isError,
    review: review.mutateAsync,
    isReviewing: review.isPending,
  };
}
