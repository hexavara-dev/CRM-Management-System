import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import { errorMessage } from "@/hooks/use-projects";
import api from "@/lib/api";
import { hasPermission } from "@/lib/permissions";

/** Adendum kontrak (/api/cost/projects/:id/addendums). Angka dikirim sebagai string desimal, tanggal YYYY-MM-DD. */
export interface CostAddendumRow {
  id: string;
  no: number;
  number: string;
  date: string;
  changes: string[];
  contractValue: string;
  /** Selisih terhadap nilai kontrak sebelumnya (adendum sebelumnya, atau anggaran). */
  change: string;
  /** null bila nilai sebelumnya 0. */
  changePercent: string | null;
  document: { name: string; url: string; type: string } | null;
}

export interface CostAddendumOverview {
  project: { id: string; name: string };
  addendums: CostAddendumRow[];
  summary: { budget: string; contractValue: string; totalChange: string };
}

export interface CostAddendumInput {
  number: string;
  date: string;
  changes: string[];
  contractValue: string;
  document: File | null;
  /** Hapus dokumen tersimpan tanpa pengganti. */
  removeDocument?: boolean;
}

const addendumForm = ({ changes, document, removeDocument, ...fields }: CostAddendumInput) => {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  form.append("changes", JSON.stringify(changes));
  if (document) form.append("document", document);
  if (removeDocument) form.append("removeDocument", "true");
  return form;
};

const key = (tenantId: string | undefined, projectId: string | undefined) => ["cost-addendums", tenantId, projectId] as const;

export function useCostAddendums(projectId: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: key(user?.tenantId, projectId),
    queryFn: async () => (await api.get<CostAddendumOverview>(`/api/cost/projects/${projectId}/addendums`)).data,
    enabled: Boolean(projectId && hasPermission(user, "cost.planning.view")),
    retry: false,
  });
}

/** Nilai kontrak ikut berubah, jadi ringkasan Termin, Cost In, dan Cost Report dimuat ulang. */
export function useCostAddendumMutations(projectId: string) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const base = `/api/cost/projects/${projectId}/addendums`;
  const apply = (overview: CostAddendumOverview) => {
    queryClient.setQueryData(key(user?.tenantId, projectId), overview);
    for (const name of ["cost-termins", "cost-in", "cost-report"]) queryClient.invalidateQueries({ queryKey: [name, user?.tenantId, projectId] });
  };

  const save = useMutation({
    mutationFn: async ({ id, ...input }: CostAddendumInput & { id?: string }) =>
      (id ? await api.put<CostAddendumOverview>(`${base}/${id}`, addendumForm(input)) : await api.post<CostAddendumOverview>(base, addendumForm(input))).data,
    onSuccess: (overview, variables) => {
      apply(overview);
      toast.success(`Adendum berhasil ${variables.id ? "diperbarui" : "ditambahkan"}`);
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal menyimpan adendum.")),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => (await api.delete<CostAddendumOverview>(`${base}/${id}`)).data,
    onSuccess: (overview) => {
      apply(overview);
      toast.success("Adendum berhasil dihapus");
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal menghapus adendum.")),
  });

  return { save, remove };
}
