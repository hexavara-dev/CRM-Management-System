import { invalidateDealData } from "@/hooks/use-create-deal";
import api from "@/lib/api";
import { apiErrorMessage } from "@/lib/api-error";
import type {
  DealHistory,
  DealLostRequest,
  DealPayment,
  DealPaymentStatus,
  DealPaymentType,
} from "@/types/deal";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

export function useDealDetailWorkflow(dealId: string) {
  const client = useQueryClient();
  const history = useQuery({
    queryKey: ["deal-history", dealId],
    queryFn: async () =>
      (await api.get<DealHistory[]>(`/api/deal/${dealId}/history`)).data,
    enabled: !!dealId,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });
  const payments = useQuery({
    queryKey: ["deal-payments", dealId],
    queryFn: async () =>
      (await api.get<DealPayment[]>(`/api/deal/${dealId}/payments`)).data,
    enabled: !!dealId,
  });
  const lostRequests = useQuery({
    queryKey: ["deal-lost-requests", dealId],
    queryFn: async () =>
      (await api.get<DealLostRequest[]>(`/api/deal/${dealId}/lost-requests`))
        .data,
    enabled: !!dealId,
  });

  const invalidate = () => {
    client.invalidateQueries({ queryKey: ["deal", dealId] });
    invalidateDealData(client);
    client.invalidateQueries({ queryKey: ["deal-history", dealId] });
    client.invalidateQueries({ queryKey: ["deal-payments", dealId] });
    client.invalidateQueries({ queryKey: ["deal-lost-requests", dealId] });
    client.invalidateQueries({ queryKey: ["deal-lost-requests-list"] });
    client.invalidateQueries({ queryKey: ["lead-archive"] });
    // Laporan Finance (Laba Rugi) memakai pembayaran & status deal.
    client.invalidateQueries({ queryKey: ["finance-ledger"] });
  };

  const addPayment = useMutation({
    mutationFn: async (data: {
      type: DealPaymentType;
      stageName: string;
      amount: number;
      status?: DealPaymentStatus;
      dueDate?: string | null;
      paidAt?: string | null;
      notes?: string | null;
    }): Promise<DealPayment> => (await api.post<DealPayment>(`/api/deal/${dealId}/payments`, data)).data,
    onSuccess: () => {
      invalidate();
      toast.success("Transaksi berhasil ditambahkan.");
    },
    onError: (error) =>
      toast.error(apiErrorMessage(error, "Gagal menambahkan transaksi.")),
  });

  const updatePayment = useMutation({
    mutationFn: async ({
      paymentId,
      data,
    }: {
      paymentId: string;
      data: {
        type?: DealPaymentType;
        stageName?: string;
        amount?: number;
        status?: DealPaymentStatus;
        dueDate?: string | null;
        paidAt?: string | null;
        notes?: string | null;
      };
    }): Promise<DealPayment> =>
      (await api.put<DealPayment>(`/api/deal/${dealId}/payments/${paymentId}`, data)).data,
    onSuccess: () => {
      invalidate();
      toast.success("Transaksi berhasil diperbarui.");
    },
    onError: (error) =>
      toast.error(apiErrorMessage(error, "Gagal memperbarui transaksi.")),
  });

  const deletePayment = useMutation({
    mutationFn: async (paymentId: string) => {
      await api.delete(`/api/deal/${dealId}/payments/${paymentId}`);
    },
    onSuccess: () => {
      invalidate();
      toast.success("Transaksi berhasil dihapus.");
    },
    onError: (error) =>
      toast.error(apiErrorMessage(error, "Gagal menghapus transaksi.")),
  });

  const uploadPaymentEvidence = useMutation({
    mutationFn: async ({ paymentId, file }: { paymentId: string; file: File }): Promise<DealPayment> => {
      const form = new FormData();
      form.append("evidence", file);
      return (await api.post<DealPayment>(`/api/deal/${dealId}/payments/${paymentId}/evidence`, form)).data;
    },
    onSuccess: () => {
      invalidate();
      toast.success("Evidence pembayaran berhasil diunggah.");
    },
    onError: (error) =>
      toast.error(apiErrorMessage(error, "Gagal mengunggah evidence pembayaran.")),
  });

  const requestLost = useMutation({
    mutationFn: async (data: { reason: string; chronology: string }) =>
      (await api.post(`/api/deal/${dealId}/lost-requests`, data)).data,
    onSuccess: () => {
      invalidate();
      toast.success("Pengajuan Lost dikirim untuk verifikasi.");
    },
    onError: (error) =>
      toast.error(apiErrorMessage(error, "Gagal mengajukan Lost Deal.")),
  });

  const reviewLost = useMutation({
    mutationFn: async (data: {
      requestId: string;
      decision: "approve" | "reject";
      reviewNotes?: string;
    }) =>
      (
        await api.post(
          `/api/deal/${dealId}/lost-requests/${data.requestId}/${data.decision}`,
          { reviewNotes: data.reviewNotes || null },
        )
      ).data,
    onSuccess: (_, data) => {
      invalidate();
      toast.success(
        data.decision === "approve"
          ? "Pengajuan Lost disetujui."
          : "Pengajuan Lost ditolak.",
      );
    },
    onError: (error) =>
      toast.error(apiErrorMessage(error, "Gagal memverifikasi Lost Deal.")),
  });

  return {
    history: history.data ?? [],
    payments: payments.data ?? [],
    lostRequests: lostRequests.data ?? [],
    isWorkflowLoading:
      history.isLoading || payments.isLoading || lostRequests.isLoading,
    addPayment: addPayment.mutateAsync,
    updatePayment: updatePayment.mutateAsync,
    deletePayment: deletePayment.mutateAsync,
    uploadPaymentEvidence: uploadPaymentEvidence.mutateAsync,
    requestLost: requestLost.mutateAsync,
    reviewLost: reviewLost.mutateAsync,
    isAddingPayment: addPayment.isPending,
    isUpdatingPayment: updatePayment.isPending,
    isDeletingPayment: deletePayment.isPending,
    isUploadingPaymentEvidence: uploadPaymentEvidence.isPending,
    isRequestingLost: requestLost.isPending,
    isReviewingLost: reviewLost.isPending,
  };
}
