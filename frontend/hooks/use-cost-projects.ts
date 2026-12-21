import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import api from "@/lib/api";
import { hasPermission } from "@/lib/permissions";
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
  /** RAP: total WBS = anggaran pelaksanaan. RAB: total WBS = nilai jual, pagu biaya = total × (100% − margin). */
  budgetType: CostBudgetType;
  /** Margin RAB (%), Decimal sebagai string; RAP selalu "0". */
  marginPercent: string;
  /** Foto proyek; null berarti memakai gambar default. */
  imageUrl: string | null;
  progress: string;
  createdAt: string;
  updatedAt: string;
}

export type CostBudgetType = "RAP" | "RAB";

export const COST_BUDGET_TYPE_LABEL: Record<CostBudgetType, string> = {
  RAP: "RAP (Rencana Anggaran Pelaksanaan)",
  RAB: "RAB (Rencana Anggaran Biaya)",
};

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
  summary: {
    totalProjects: number;
    totalBudget: number;
    /** Pengeluaran disetujui. */
    totalRealization: number;
    /** Pengeluaran yang masih menunggu atau diproses. */
    totalRequest: number;
    byStatus: Partial<Record<CostProjectStatus, number>>;
  };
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
  budgetType: CostBudgetType;
  marginPercent: number;
}

/** Semua key proyek per company; daftar dan detail sama-sama dimuat ulang setelah perubahan. */
const rootKey = (tenantId: string | undefined) => ["cost-projects", tenantId] as const;

export function useCostProjectList(filters: CostProjectFilters) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...rootKey(user?.tenantId), "list", filters],
    queryFn: async () => (await api.get<CostProjectList>("/api/cost/projects", { params: filters })).data,
    enabled: Boolean(hasPermission(user, "cost.projects.view")),
    placeholderData: keepPreviousData,
  });
}

export function useCostProject(id: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...rootKey(user?.tenantId), "detail", id],
    queryFn: async () => (await api.get<CostProjectDetail>(`/api/cost/projects/${id}`)).data,
    enabled: Boolean(id && hasPermission(user, "cost.projects.view")),
    retry: false,
  });
}

/** Sebutan anggaran proyek sesuai pengaturannya (RAB/RAP); netral selama jenisnya belum diketahui. */
export function useCostBudgetLabel(projectId: string | undefined) {
  return useCostProject(projectId).data?.budgetType ?? "Anggaran";
}

/** Project Manager dan Mandor aktif yang bisa ditugaskan (khusus pengelola proyek). */
export function useCostProjectMemberOptions(enabled: boolean) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...rootKey(user?.tenantId), "member-options"],
    queryFn: async () => (await api.get<CostProjectMemberUser[]>("/api/cost/projects/member-options")).data,
    enabled: enabled && Boolean(hasPermission(user, "cost.projects.manage")),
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

/** Termin di wizard proyek; `id` terisi untuk termin yang sudah tersimpan (mode ubah). */
export interface CostProjectTerminDraft {
  id?: string;
  description: string | null;
  nominal: number;
  progressPercent: number | null;
}

export interface CostProjectWizardInput {
  project: CostProjectInput;
  termins: CostProjectTerminDraft[];
  categoryIds: string[];
  image?: File | null;
  removeImage?: boolean;
}

function projectForm(data: Record<string, unknown>, image?: File | null) {
  const form = new FormData();
  form.append("data", JSON.stringify(data));
  if (image) form.append("image", image);
  return form;
}

/**
 * Simpan wizard proyek. Tambah: satu request (proyek, termin, kategori, dan foto dalam satu transaksi).
 * Ubah: perbarui proyek & foto, kategori CBS, lalu termin yang dihapus/diubah/ditambah.
 */
export function useCostProjectWizard() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, input, existingTermins }: { id?: string; input: CostProjectWizardInput; existingTermins?: CostProjectTerminDraft[] }) => {
      const { project, termins, categoryIds, image, removeImage } = input;
      if (!id) {
        const body = { ...project, termins: termins.map(({ id: _id, ...termin }) => termin), categoryIds };
        return (await api.post<CostProjectDetail>("/api/cost/projects", projectForm(body, image))).data;
      }
      await api.put(`/api/cost/projects/${id}`, projectForm({ ...project, ...(removeImage ? { removeImage: true } : {}) }, image));
      await api.put(`/api/cost/projects/${id}/categories`, { categoryIds });
      const base = `/api/cost/projects/${id}/termins`;
      const keep = new Set(termins.map((termin) => termin.id).filter(Boolean));
      // Hapus dari belakang dulu agar urutan persentase progress termin lain tetap valid.
      for (const termin of [...(existingTermins ?? [])].reverse()) {
        if (termin.id && !keep.has(termin.id)) await api.delete(`${base}/${termin.id}`);
      }
      for (const termin of termins) {
        const body = { description: termin.description, nominal: termin.nominal, progressPercent: termin.progressPercent };
        if (!termin.id) {
          await api.post(base, { category: "TERMIN", ...body });
          continue;
        }
        const before = existingTermins?.find((row) => row.id === termin.id);
        const changed =
          !before || before.description !== termin.description || before.nominal !== termin.nominal || before.progressPercent !== termin.progressPercent;
        if (changed) await api.put(`${base}/${termin.id}`, body);
      }
      return (await api.get<CostProjectDetail>(`/api/cost/projects/${id}`)).data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: rootKey(user?.tenantId) });
      queryClient.invalidateQueries({ queryKey: ["cost-termins", user?.tenantId] });
      queryClient.invalidateQueries({ queryKey: ["cost-master", user?.tenantId, "categories"] });
      toast.success(`Proyek berhasil ${variables.id ? "diperbarui" : "ditambahkan"}`);
    },
    onError: (error, variables) => {
      // Mode ubah tidak satu transaksi; muat ulang agar tampilan sesuai data yang sudah tersimpan.
      if (variables.id) queryClient.invalidateQueries({ queryKey: rootKey(user?.tenantId) });
      toast.error(errorMessage(error, "Gagal menyimpan proyek. Periksa kembali data proyek dan termin."));
    },
  });
}
