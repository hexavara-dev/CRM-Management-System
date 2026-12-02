import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import { errorMessage } from "@/hooks/use-projects";
import api from "@/lib/api";

export type AttributeDefinition = {
  id: string;
  name: string;
  code: string;
  dataType: "NUMBER" | "STRING";
  source: "UNIT_TYPE" | "PROJECT";
  iconKey: string | null;
  unit: string | null;
  isActive: boolean;
  usageCount: number;
};

export type AttributeDefinitionInput = Pick<
  AttributeDefinition,
  "name" | "dataType" | "unit"
> & { isActive?: boolean };

const key = (tenantId: string | undefined) =>
  ["attribute-definitions", tenantId] as const;

export function useAttributeDefinitions() {
  const { user } = useAuth();
  return useQuery({
    queryKey: key(user?.tenantId),
    queryFn: async () =>
      (await api.get<{ data: AttributeDefinition[] }>("/api/attributes")).data
        .data,
    enabled: !!user,
  });
}

export function useSaveAttributeDefinition() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      data,
    }: { id?: string; data: AttributeDefinitionInput }) => {
      const payload = {
        ...data,
        unit: data.unit?.trim() || null,
      };
      return id
        ? (await api.put<AttributeDefinition>(`/api/attributes/${id}`, payload))
            .data
        : (await api.post<AttributeDefinition>("/api/attributes", payload))
            .data;
    },
    onSuccess: async (_result, variables) => {
      await queryClient.invalidateQueries({ queryKey: key(user?.tenantId) });
      toast.success(
        variables.id ? "Spesifikasi diperbarui." : "Spesifikasi ditambahkan.",
      );
    },
    onError: (error) =>
      toast.error(errorMessage(error, "Gagal menyimpan spesifikasi.")),
  });
}

export function useDeleteAttributeDefinition() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => api.delete(`/api/attributes/${id}`),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: key(user?.tenantId) });
      toast.success("Spesifikasi dihapus.");
    },
    onError: (error) =>
      toast.error(errorMessage(error, "Spesifikasi tidak dapat dihapus.")),
  });
}
