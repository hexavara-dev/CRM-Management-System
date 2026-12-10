import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import api from "@/lib/api";
import type { CostCategoryType } from "@/hooks/use-cost-master";
import { errorMessage } from "@/hooks/use-projects";
import type { CompanyRole } from "@/lib/roles";

/** Proyek konstruksi Cost Management (/api/cost/projects). */
export type CostProjectStatus = "ONGOING" | "FINISH" | "CLOSED" | "MAINTENANCE" | "CANCELED" | "HOLD";

export const COST_PROJECT_STATUS_LABEL: Record<CostProjectStatus, string> = {
  ONGOING: "Berjalan",
  FINISH: "Selesai",
  CLOSED: "Ditutup",
  MAINTENANCE: "Pemeliharaan",
  CANCELED: "Dibatalkan",
  HOLD: "Ditahan",
};

export interface CostProject {
  id: string;
  name: string;
  description: string | null;
  location: string | null;
  /** Decimal dari Prisma dikirim sebagai string. */
  budget: string;
  startDate: string;
  endDate: string;
  status: CostProjectStatus;
  isTerminByProgress: boolean;
  progress: string;
  createdAt: string;
  updatedAt: string;
}

export interface CostProjectListItem extends CostProject {
  _count: { members: number; categories: number };
}

export interface CostProjectMemberUser {
  id: string;
  name: string | null;
  email: string;
  role: CompanyRole;
}

export interface CostProjectDetail extends CostProject {
  createdBy: { id: string; name: string | null; email: string } | null;
  members: { id: string; assignedAt: string; user: CostProjectMemberUser & { isActive: boolean } }[];
  categories: {
    id: string;
    selectedAt: string;
    category: { id: string; name: string; costType: CostCategoryType; isActive: boolean };
  }[];
}

export interface CostProjectFilters {
  page: number;
  limit: number;
  search?: string;
  status?: CostProjectStatus;
}

export interface CostProjectList {
  data: CostProjectListItem[];
  meta: { total: number; page: number; limit: number; totalPages: number };
  summary: { totalProjects: number; totalBudget: number; byStatus: Partial<Record<CostProjectStatus, number>> };
}

export interface CostProjectInput {
  name: string;
  location: string;
  description: string;
  budget: number;
  startDate: string;
  endDate: string;
  status?: CostProjectStatus;
  isTerminByProgress: boolean;
}

/** Semua key proyek per company; daftar dan detail sama-sama dimuat ulang setelah perubahan. */
const rootKey = (tenantId: string | undefined) => ["cost-projects", tenantId] as const;

export function useCostProjectList(filters: CostProjectFilters) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...rootKey(user?.tenantId), "list", filters],
    queryFn: async () => (await api.get<CostProjectList>("/api/cost/projects", { params: filters })).data,
    enabled: Boolean(user?.permissions?.includes("cost.projects.view")),
    placeholderData: keepPreviousData,
  });
}

export function useCostProject(id: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...rootKey(user?.tenantId), "detail", id],
    queryFn: async () => (await api.get<CostProjectDetail>(`/api/cost/projects/${id}`)).data,
    enabled: Boolean(id && user?.permissions?.includes("cost.projects.view")),
    retry: false,
  });
}

/** Project Manager dan Mandor aktif yang bisa ditugaskan (khusus pengelola proyek). */
export function useCostProjectMemberOptions(enabled: boolean) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...rootKey(user?.tenantId), "member-options"],
    queryFn: async () => (await api.get<CostProjectMemberUser[]>("/api/cost/projects/member-options")).data,
    enabled: enabled && Boolean(user?.permissions?.includes("cost.projects.manage")),
  });
}

export function useCostProjectMutations() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: rootKey(user?.tenantId) });

  const save = useMutation({
    mutationFn: async ({ id, ...body }: CostProjectInput & { id?: string }) =>
      (id ? await api.put<CostProjectDetail>(`/api/cost/projects/${id}`, body) : await api.post<CostProjectDetail>("/api/cost/projects", body)).data,
    onSuccess: (_data, variables) => {
      refresh();
      toast.success(`Proyek berhasil ${variables.id ? "diperbarui" : "ditambahkan"}`);
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal menyimpan proyek. Pastikan nama proyek belum dipakai.")),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => api.delete(`/api/cost/projects/${id}`),
    onSuccess: () => {
      refresh();
      toast.success("Proyek berhasil dihapus");
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal menghapus proyek.")),
  });

  const setMembers = useMutation({
    mutationFn: async ({ id, userIds }: { id: string; userIds: string[] }) => api.put(`/api/cost/projects/${id}/members`, { userIds }),
    onSuccess: () => {
      refresh();
      toast.success("Anggota proyek berhasil diperbarui");
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal memperbarui anggota proyek.")),
  });

  const setCategories = useMutation({
    mutationFn: async ({ id, categoryIds }: { id: string; categoryIds: string[] }) =>
      api.put(`/api/cost/projects/${id}/categories`, { categoryIds }),
    onSuccess: () => {
      refresh();
      // Master data menampilkan apakah kategori dipakai; muat ulang juga.
      queryClient.invalidateQueries({ queryKey: ["cost-master", user?.tenantId, "categories"] });
      toast.success("Kategori CBS proyek berhasil diperbarui");
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal memperbarui kategori CBS proyek.")),
  });

  return { save, remove, setMembers, setCategories };
}
