import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import api from "@/lib/api";
import { useAuth } from "@/components/auth/auth-provider";
import { errorMessage } from "@/hooks/use-projects";
import type { ActivityColor } from "@/hooks/use-lead-activity-types";

export interface LeadArchiveCategory {
  id: string;
  /** Kode kategori bawaan (NOT_RESPOND, INVALID, NOT_QUALIFIED, DEAL_LOST); null untuk kategori buatan user. */
  code: string | null;
  name: string;
  color: string;
  /** Kategori sistem (Deal Lost) diisi otomatis dari alur Lost Deal. */
  isSystem: boolean;
  isActive: boolean;
  sortOrder: number;
  leadCount: number;
  createdAt: string;
  updatedAt: string;
}

export type LeadArchiveCategoryPayload = { name: string; color: ActivityColor; isActive: boolean };

const KEY = "lead-archive-categories";

/** Seluruh kategori arsip company (jumlahnya sedikit, jadi tanpa paginasi). */
export function useLeadArchiveCategories() {
  const { user } = useAuth();
  return useQuery({
    queryKey: [KEY, user?.tenantId],
    queryFn: async () =>
      (await api.get<{ data: LeadArchiveCategory[] }>("/api/lead-archive-categories", { params: { page: 1, limit: 100 } })).data.data,
    enabled: !!user,
  });
}

/** Kategori yang bisa dipilih manual: aktif dan bukan kategori sistem. */
export function useSelectableArchiveCategories() {
  const query = useLeadArchiveCategories();
  const options = useMemo(() => (query.data ?? []).filter((category) => category.isActive && !category.isSystem), [query.data]);
  return { ...query, options };
}

function useInvalidate() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: [KEY] });
    queryClient.invalidateQueries({ queryKey: ["lead-archive"] });
  };
}

export function useSaveLeadArchiveCategory() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, data }: { id?: string; data: Partial<LeadArchiveCategoryPayload> }) =>
      id
        ? (await api.put<LeadArchiveCategory>(`/api/lead-archive-categories/${id}`, data)).data
        : (await api.post<LeadArchiveCategory>("/api/lead-archive-categories", data)).data,
    onSuccess: (_category, { id }) => {
      invalidate();
      toast.success(id ? "Kategori arsip diperbarui" : "Kategori arsip ditambahkan");
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal menyimpan kategori arsip.")),
  });
}

export function useReorderLeadArchiveCategories() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      await api.put("/api/lead-archive-categories/reorder", { ids });
    },
    onSuccess: () => {
      invalidate();
      toast.success("Urutan kategori disimpan");
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal mengubah urutan kategori.")),
  });
}

export function useDeleteLeadArchiveCategory() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/api/lead-archive-categories/${id}`);
    },
    onSuccess: () => {
      invalidate();
      toast.success("Kategori arsip dihapus");
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal menghapus kategori arsip.")),
  });
}
