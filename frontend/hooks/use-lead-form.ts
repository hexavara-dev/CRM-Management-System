import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import api from "@/lib/api";
import { useAuth } from "@/components/auth/auth-provider";
import type { FormField } from "@/hooks/use-form-templates";
import type { DealLeadOption } from "@/hooks/use-create-deal";

/** Template default company beserta versi terbarunya (GET /api/lead-form). */
export interface LeadFormDefinition {
  templateId: string;
  name: string;
  versionId: string;
  version: number;
  fields: FormField[];
  showDealCreationOption: boolean;
}

export type LeadFormSubmission = {
  templateVersionId: string;
  values: Record<string, unknown>;
};

const KEY = "lead-form";

/** Form Add Lead; selalu dimuat ulang saat dialog dibuka agar mengikuti template terbaru. */
export function useLeadForm(enabled: boolean) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [KEY, user?.tenantId],
    queryFn: async () => (await api.get<LeadFormDefinition>("/api/lead-form")).data,
    enabled: !!user && enabled,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
    retry: false,
  });
}

export function useSubmitLeadForm() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ documents = [], ...submission }: LeadFormSubmission & { documents?: { name: string; file: File }[] }) => {
      // Tanpa evidence tetap JSON biasa; dengan evidence, Lead dan berkas dikirim dalam satu permintaan
      // sehingga backend menyimpan keduanya sebagai satu kesatuan.
      if (!documents.length) return (await api.post<DealLeadOption>("/api/lead-form/submissions", submission)).data;
      const form = new FormData();
      form.append(
        "payload",
        JSON.stringify({ ...submission, documents: documents.map(({ name }, fileIndex) => ({ name, fileIndex })) }),
      );
      for (const { file } of documents) form.append("documents", file);
      return (await api.post<DealLeadOption>("/api/lead-form/submissions", form)).data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      // Versi template terkunci setelah dipakai Lead.
      queryClient.invalidateQueries({ queryKey: ["form-templates"] });
      toast.success("Lead berhasil ditambahkan");
    },
  });
}
