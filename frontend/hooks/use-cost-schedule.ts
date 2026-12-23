import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import { errorMessage } from "@/hooks/use-projects";
import api from "@/lib/api";
import { hasPermission } from "@/lib/permissions";

/** Jadwal pekerjaan WBS per minggu (/api/cost/projects/:id/schedule). Tanggal berupa YYYY-MM-DD. */
export interface CostScheduleWeek {
  /** Awal minggu kalender: Senin, atau tanggal 1 bila bulan dimulai di tengah minggu. Kunci penyimpanan. */
  weekStart: string;
  /** Minggu ke-berapa di bulannya (1 = minggu yang memuat tanggal 1). */
  index: number;
  /** Awal dan akhir minggu setelah dipotong tanggal proyek. */
  start: string;
  end: string;
  /** YYYY-MM */
  month: string;
}

export interface CostScheduleItem {
  id: string;
  parentId: string | null;
  code: string;
  level: number;
  isLeaf: boolean;
  description: string;
  volume: string;
  unit: string | null;
  total: string;
  weeks: { weekStart: string; percent: number }[];
  /** Target per bulan (YYYY-MM); 0 = bulan ditandai tanpa target. */
  months: { month: string; percent: number }[];
}

export interface CostScheduleOverview {
  project: { id: string; name: string; startDate: string; endDate: string };
  weeks: CostScheduleWeek[];
  items: CostScheduleItem[];
  summary: {
    progress: string;
    plannedToday: string;
    /** SCHEDULE = dari jadwal; IDEAL = kurva ideal karena jadwal belum lengkap. */
    planSource: "SCHEDULE" | "IDEAL";
    status: "ON_TRACK" | "LATE" | "FINISHED";
    /** Pekerjaan bervolume, dan yang jadwalnya belum 100%. */
    itemCount: number;
    incompleteCount: number;
  };
}

export type CostScheduleInput = { wbsItemId: string; weeks: { weekStart: string; percent: number }[]; months: { month: string; percent: number }[] }[];

const key = (tenantId: string | undefined, projectId: string | undefined) => ["cost-schedule", tenantId, projectId] as const;

export function useCostSchedule(projectId: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: key(user?.tenantId, projectId),
    queryFn: async () => (await api.get<CostScheduleOverview>(`/api/cost/projects/${projectId}/schedule`)).data,
    enabled: Boolean(projectId && hasPermission(user, "cost.planning.view")),
    retry: false,
  });
}

/** Menyimpan jadwal pekerjaan yang berubah saja; Progress Monitoring dimuat ulang karena rencananya ikut berubah. */
export function useSaveCostSchedule(projectId: string) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (items: CostScheduleInput) => (await api.put<CostScheduleOverview>(`/api/cost/projects/${projectId}/schedule`, { items })).data,
    onSuccess: (overview) => {
      queryClient.setQueryData(key(user?.tenantId, projectId), overview);
      queryClient.invalidateQueries({ queryKey: ["cost-progress", user?.tenantId, projectId] });
      toast.success("Jadwal berhasil disimpan");
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal menyimpan jadwal.")),
  });
}
