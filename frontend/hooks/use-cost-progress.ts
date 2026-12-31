import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import api from "@/lib/api";
import { hasPermission } from "@/lib/permissions";
import type { CostTerminCategory } from "@/hooks/use-cost-termins";
import { errorMessage } from "@/hooks/use-projects";

/** Progres proyek, kurva S, dan laporan lapangan (/api/cost/projects/:id/progress). Angka berupa string desimal. */
export interface CostProgressOverview {
  project: { id: string; name: string; startDate: string; endDate: string; isTerminByProgress: boolean };
  summary: {
    progress: string;
    plannedToday: string;
    deviation: string;
    status: "ON_TRACK" | "LATE" | "FINISHED";
    /** SCHEDULE = dari Schedule Timeline; IDEAL = kurva ideal karena jadwal belum lengkap. */
    planSource: "SCHEDULE" | "IDEAL";
    /** Pekerjaan bervolume, dan yang jadwalnya belum 100%. */
    plannableCount: number;
    incompleteCount: number;
    lastReportDate: string | null;
    reportCount: number;
    itemCount: number;
    completedItems: number;
  };
  items: { id: string; code: string; description: string; unit: string | null; volume: string; total: string; done: string; remaining: string; percent: string }[];
  termins: {
    id: string;
    category: CostTerminCategory;
    label: string;
    progressPercent: string | null;
    plannedValue: string;
    doneValue: string;
    percent: string;
    readyToBill: boolean;
  }[];
  curve: { date: string; planned: number; actual: number | null }[];
  /** Kurva yang sama dengan titik di akhir setiap bulan. */
  curveMonthly: { date: string; planned: number; actual: number | null }[];
}

export interface CostProgressReport {
  id: string;
  reportDate: string;
  volume: string;
  description: string;
  createdAt: string;
  wbsItem: { id: string; code: string | null; description: string; unit: string | null };
  reportedBy: { id: string; name: string | null } | null;
  photos: { id: string; fileName: string; fileUrl: string; fileType: string }[];
  canDelete: boolean;
}

export interface CostProgressInput {
  wbsItemId: string;
  reportDate: string;
  volume: string;
  description: string;
  photos: File[];
}

const overviewKey = (tenantId: string | undefined, projectId: string | undefined) => ["cost-progress", tenantId, projectId] as const;
const reportsKey = (tenantId: string | undefined, projectId: string | undefined) => ["cost-progress-reports", tenantId, projectId] as const;

export function useCostProgress(projectId: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: overviewKey(user?.tenantId, projectId),
    queryFn: async () => (await api.get<CostProgressOverview>(`/api/cost/projects/${projectId}/progress`)).data,
    enabled: Boolean(projectId && hasPermission(user, "cost.progress.view")),
    retry: false,
  });
}

export function useCostProgressReports(projectId: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: reportsKey(user?.tenantId, projectId),
    queryFn: async () => (await api.get<{ reports: CostProgressReport[] }>(`/api/cost/projects/${projectId}/progress/reports`)).data,
    enabled: Boolean(projectId && hasPermission(user, "cost.progress.view")),
    retry: false,
  });
}

/** Catat dan hapus mengembalikan ringkasan terbaru; riwayat, WBS, dan data proyek (kolom progres) dimuat ulang. */
export function useCostProgressMutations(projectId: string) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const base = `/api/cost/projects/${projectId}/progress/reports`;
  const apply = (overview: CostProgressOverview) => {
    queryClient.setQueryData(overviewKey(user?.tenantId, projectId), overview);
    queryClient.invalidateQueries({ queryKey: reportsKey(user?.tenantId, projectId) });
    queryClient.invalidateQueries({ queryKey: ["cost-wbs", user?.tenantId, projectId] });
    queryClient.invalidateQueries({ queryKey: ["cost-projects", user?.tenantId] });
  };

  const create = useMutation({
    mutationFn: async ({ photos, ...fields }: CostProgressInput) => {
      const form = new FormData();
      for (const [name, value] of Object.entries(fields)) form.append(name, value);
      for (const photo of photos) form.append("photos", photo);
      return (await api.post<CostProgressOverview>(base, form)).data;
    },
    onSuccess: (overview) => {
      apply(overview);
      toast.success("Progres berhasil dicatat");
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal mencatat progres.")),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => (await api.delete<CostProgressOverview>(`${base}/${id}`)).data,
    onSuccess: (overview) => {
      apply(overview);
      toast.success("Laporan progres berhasil dihapus");
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal menghapus laporan progres.")),
  });

  return { create, remove };
}
