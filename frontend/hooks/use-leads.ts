import api from "@/lib/api";
import { apiErrorMessage } from "@/lib/api-error";
import { normalizeCollection } from "@/lib/api-response";
import { LeadFormData } from "@/schemas/lead.schema";
import type { Lead, LeadSummary } from "@/types/lead";
import { Viewing } from "@/types/viewing";
import { useAuth } from "@/components/auth/auth-provider";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PaginatedResponse } from "@/types/api";

type UseLeadsOptions = {
  page?: number;
  limit?: number;
  useServerPagination?: boolean;
  additionalParams?: Record<string, unknown>;
  getAll?: boolean;
  fetchAllPages?: boolean;
};

export type LeadSurveyViewingPayload = {
  customerId: string;
  actorId?: string;
  statusId?: string;
  unitId: string;
  scheduledAt: string;
  durationMinutes?: number | null;
  name?: string;
  email?: string;
  notes?: string;
};

export function useLeads(options: UseLeadsOptions = {}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const tenantId = user?.tenantId;
  const {
    page,
    limit,
    useServerPagination = false,
    additionalParams,
    getAll = false,
    fetchAllPages = false,
  } = options;

  const queryParams = {
    ...(additionalParams ?? {}),
    ...(useServerPagination &&
    typeof page === "number" &&
    typeof limit === "number"
      ? { page, limit }
      : {}),
  };

  const leadsQuery = useQuery<PaginatedResponse<Lead[]>>({
    queryKey: [
      "leads",
      {
        page,
        limit,
        useServerPagination,
        additionalParams: additionalParams ?? {},
        fetchAllPages,
      },
    ],
    queryFn: async () => {
      const response = await api.get<PaginatedResponse<Lead[]>>(`/api/lead`, {
        params: queryParams,
      });
      if (fetchAllPages && (response.data.meta?.totalPages ?? 1) > 1) {
        const remaining = await Promise.all(
          Array.from(
            { length: (response.data.meta?.totalPages ?? 1) - 1 },
            (_, index) =>
              api.get<PaginatedResponse<Lead[]>>("/api/lead", {
                params: { ...queryParams, page: index + 2, limit: 100 },
              }),
          ),
        );
        return {
          ...response.data,
          data: [
            ...normalizeCollection<Lead>(response.data),
            ...remaining.flatMap((pageResponse) =>
              normalizeCollection<Lead>(pageResponse.data),
            ),
          ],
        };
      }
      const totalPages = response.data.meta?.totalPages;
      if (
        useServerPagination &&
        typeof page === "number" &&
        typeof limit === "number" &&
        typeof totalPages === "number" &&
        page > Math.max(totalPages, 1)
      ) {
        const correctedPage = Math.max(totalPages, 1);
        const correctedResponse = await api.get<PaginatedResponse<Lead[]>>(
          "/api/lead",
          { params: { ...queryParams, page: correctedPage } },
        );
        return correctedResponse.data;
      }
      return response.data;
    },
    enabled: getAll,
  });

  const createLeadMutation = useMutation({
    mutationFn: async (data: LeadFormData) => {
      if (!tenantId) {
        throw new Error("Not authenticated - no tenant ID");
      }
      const response = await api.post<Lead>("/api/lead", data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      toast.success("Lead created successfully");
    },
    onError: (error: unknown) => {
      toast.error(apiErrorMessage(error, "Gagal membuat Lead."));
    },
  });

  const updateLeadMutation = useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: string;
      data:
        | (Partial<LeadFormData> & {
            stageId?: string;
            statusId?: string;
            assignedUserId?: string;
          })
        /** Payload form edit berbasis template (field sistem + customValues). */
        | Record<string, unknown>;
    }) => {
      const response = await api.put<Lead>(`/api/lead/${id}`, data);
      return response.data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      queryClient.invalidateQueries({ queryKey: ["lead", variables.id] });
      toast.success("Lead updated successfully");
    },
    onError: (error: unknown) => {
      toast.error(apiErrorMessage(error, "Gagal memperbarui Lead."));
    },
  });

  const setLeadStageMutation = useMutation({
    mutationFn: async ({
      id,
      stageName,
      evidenceAttachmentIds,
    }: {
      id: string;
      stageName: string;
      evidenceAttachmentIds?: string[];
    }) => {
      const response = await api.post<Lead>(`/api/lead/${id}/set-stage`, {
        stageName,
        evidenceAttachmentIds,
      });
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
    },
    onError: (error: unknown) => {
      toast.error(apiErrorMessage(error, "Gagal memperbarui fase Lead."));
    },
  });

  const transitionLeadStageMutation = useMutation({
    mutationFn: async ({ id, targetStageId, expectedSourceStageId, documents = [] }: { id: string; targetStageId: string; expectedSourceStageId: string; documents?: { name: string; file: File }[] }) => {
      const form = new FormData();
      form.append("payload", JSON.stringify({ targetStageId, expectedSourceStageId, documents: documents.map(({ name }, fileIndex) => ({ name, fileIndex })) }));
      for (const { file } of documents) form.append("documents", file);
      return (await api.post<{ id: string; stageId: string }>(`/api/lead/${id}/transition-stage`, form)).data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      queryClient.invalidateQueries({ queryKey: ["lead", variables.id] });
      toast.success("Fase Lead berhasil diperbarui.");
    },
    onError: (error: unknown) => toast.error(apiErrorMessage(error, "Gagal memindahkan fase Lead.")),
  });

  const transitionLeadStageWithViewingMutation = useMutation({
    mutationFn: async ({
      id,
      targetStageId,
      expectedSourceStageId,
      documents = [],
      viewing,
    }: {
      id: string;
      targetStageId: string;
      expectedSourceStageId: string;
      documents?: { name: string; file: File }[];
      viewing: LeadSurveyViewingPayload;
    }) => {
      const form = new FormData();
      form.append("payload", JSON.stringify({
        targetStageId,
        expectedSourceStageId,
        documents: documents.map(({ name }, fileIndex) => ({ name, fileIndex })),
        viewing,
      }));
      for (const { file } of documents) form.append("documents", file);
      return (await api.post<{ id: string; stageId: string; viewingId: string }>(`/api/lead/${id}/transition-stage-with-viewing`, form)).data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      queryClient.invalidateQueries({ queryKey: ["lead", variables.id] });
      queryClient.invalidateQueries({ queryKey: ["viewings"] });
      queryClient.invalidateQueries({ queryKey: ["lead-survey-viewing", variables.id, variables.targetStageId] });
      toast.success("Fase Lead dan jadwal Visit berhasil disimpan.");
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Gagal menyimpan fase Lead dan jadwal Visit.")),
  });

  return {
    leads: normalizeCollection<Lead>(leadsQuery.data),
    pagination: leadsQuery.data?.meta ?? null,
    summary: (leadsQuery.data as { summary?: LeadSummary } | undefined)?.summary,
    isLoading: leadsQuery.isLoading,
    isFetching: leadsQuery.isFetching,
    isSuccess: leadsQuery.isSuccess,
    isError: leadsQuery.isError,
    error: leadsQuery.error,
    createLead: createLeadMutation.mutateAsync,
    updateLead: updateLeadMutation.mutateAsync,
    setLeadStage: setLeadStageMutation.mutateAsync,
    transitionLeadStage: transitionLeadStageMutation.mutateAsync,
    transitionLeadStageWithViewing: transitionLeadStageWithViewingMutation.mutateAsync,
    isCreating: createLeadMutation.isPending,
    isUpdating: updateLeadMutation.isPending,
    isTransitioningStage: transitionLeadStageMutation.isPending || transitionLeadStageWithViewingMutation.isPending,
  };
}

/** Jadwal survey yang sama dipakai kembali bila Lead kembali ke fase survey tersebut. */
export function useLeadSurveyViewing(leadId?: string, surveyStageId?: string) {
  return useQuery({
    queryKey: ["lead-survey-viewing", leadId, surveyStageId],
    queryFn: async () =>
      (await api.get<Viewing | null>(`/api/lead/${leadId}/survey-viewing`, {
        params: { stageId: surveyStageId },
      })).data,
    enabled: Boolean(leadId && surveyStageId),
    // A failed prefill lookup must not prevent the transactional upsert on save.
    retry: false,
  });
}

export function useLeadDetail(id: string) {
  return useQuery<Lead>({
    queryKey: ["lead", id],
    queryFn: async () => {
      const response = await api.get(`/api/lead/${id}`);
      return response.data;
    },
    enabled: !!id,
  });
}
