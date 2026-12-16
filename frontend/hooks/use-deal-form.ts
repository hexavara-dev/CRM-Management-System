import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import type { FormField } from "@/hooks/use-form-templates";
import api from "@/lib/api";

/** Template Deal beserta versinya (GET /api/deal-form atau /api/deal/:id/form). */
export interface DealFormDefinition {
  templateId?: string;
  name?: string;
  versionId: string;
  version: number;
  fields: FormField[];
}

const KEY = "deal-form";

/** Form Tambah Deal dari template default; selalu dimuat ulang agar mengikuti template terbaru. */
export function useDealForm(enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [KEY, user?.tenantId],
    queryFn: async () => (await api.get<DealFormDefinition>("/api/deal-form")).data,
    enabled: !!user && enabled,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
    retry: false,
  });
}

/** Template Deal yang dipakai satu Deal (versi saat Deal dibuat); untuk Edit dan detail Deal. */
export function useDealTemplateOf(dealId: string | undefined, enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [KEY, user?.tenantId, dealId],
    queryFn: async () => (await api.get<DealFormDefinition>(`/api/deal/${dealId}/form`)).data,
    enabled: !!user && !!dealId && enabled,
    retry: false,
  });
}
