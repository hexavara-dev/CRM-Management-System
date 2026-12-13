import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import api from "@/lib/api";
import { invalidateProductData } from "@/lib/product-cache";

// Proyek adalah product di backend: `products` (nama, kode, deskripsi, status) + akar `product_categories`.

export interface UnitSummary {
  total: number;
  available: number;
  reserved: number;
  booked: number;
  sold: number;
  blocked: number;
}

export interface ProjectLocation {
  province: string | null;
  city: string | null;
  subdistrict: string | null;
  village: string | null;
  address: string | null;
  postalCode: string | null;
  mapsUrl: string | null;
}

export interface ProjectListItem extends ProjectLocation {
  id: string;
  name: string;
  code: string;
  description: string | null;
  isActive: boolean;
  coverUrl: string | null;
  totalSlots: number;
  unitSummary?: UnitSummary;
  variantCount: number;
  minBasePrice: number | null;
}

export interface ProjectList {
  data: ProjectListItem[];
  meta: { total: number; page: number; limit: number; totalPages: number };
  summary: { total: number; active: number; inactive: number };
}

export interface ProjectDetail extends ProjectLocation {
  id: string;
  name: string;
  code: string;
  description: string | null;
  isActive: boolean;
  /** Berkas presentasi; null bila belum diunggah. */
  presentationUrl: string | null;
  presentationName: string | null;
  presentationType: string | null;
  category: { id: string; name: string; type: string; siteplanImg: string | null };
  variants: {
    id: string;
    name: string;
    basePrice: number;
    currentPrice: number;
    stock: number;
    typeVariants: {
      id: string;
      name: string;
      code: string | null;
      basePrice: number;
      currentPrice: number;
      minPrice: number | null;
      stock: number;
      priceAdditions: {
        id: string;
        name: string;
        type: "NOMINAL" | "PERCENTAGE";
        value: number;
        description: string | null;
        sortOrder: number;
      }[];
      isActive: boolean;
      unitCount: number;
    }[];
  }[];
  totalSlots: number;
  media: {
    id: string;
    fileUrl: string;
    mediaType: string;
    isPrimary: boolean;
    variantId: string | null;
    typeVariantId: string | null;
    unitId: string | null;
  }[];
  unitSummary?: UnitSummary;
  attributes: {
    id: string;
    variantId: string | null;
    typeVariantId: string | null;
    value: number;
    attribute: ProjectAttribute;
  }[];
  facilities: ProjectFacility[];
}

export interface ProjectEditData extends ProjectDetail {
  locations: {
    id: string;
    parentId: string | null;
    name: string;
    code: string;
    type: string;
  }[];
  units: {
    id: string;
    categoryId: string;
    variantId: string;
    typeVariantId: string;
    code: string;
    status: string;
    /** Punya reservasi/deal: status mengikuti transaksi, tidak bisa ditandai terjual manual. */
    hasTransactions: boolean;
    /** Alasan unit tidak boleh dihapus (reservasi, deal, riwayat harga, status), atau null. */
    deleteBlocker: string | null;
    media: { id: string; fileUrl: string; isPrimary: boolean; sortOrder: number }[];
  }[];
}

export interface ProjectAttribute {
  id: string;
  name: string;
  code: string;
  iconKey: string | null;
  isActive: boolean;
}

export interface ProjectFacility {
  id: string;
  name: string;
  code: string;
  iconKey: string | null;
  description: string | null;
  isActive: boolean;
}

export interface CreateProjectPayload {
  name: string;
  description?: string;
  province?: string;
  city?: string;
  subdistrict?: string;
  village?: string;
  address?: string;
  postalCode?: string;
  mapsUrl?: string;
  isActive: boolean;
  facilityAttributeIds?: string[];
  variants: {
    id?: string;
    name: string;
    mediaOrder: string[];
    typeVariants: {
      mediaOrder: string[];
      id?: string;
      name: string;
      code?: string;
      basePrice: number;
      stock: number;
      priceAdditions: {
        id?: string;
        name: string;
        type: "NOMINAL" | "PERCENTAGE";
        value: number;
        description?: string;
        sortOrder: number;
      }[];
      attributes: {
        name: string;
        code: string;
        dataType: "NUMBER" | "STRING";
        value: number;
        unit?: string;
      }[];
    }[];
  }[];
  locations: {
    id?: string;
    key: string;
    parentKey: string | null;
    name: string;
    type: "CLUSTER" | "ZONE" | "BLOCK" | "TOWER" | "FLOOR";
  }[];
  units: {
    id?: string;
    code: string;
    variantIndex: number;
    typeVariantIndex: number;
    locationKey?: string;
    /** Hanya status yang boleh diatur dari hierarki. */
    status?: "AVAILABLE" | "SOLD" | "BLOCKED";
  }[];
}

export type UpdateProjectPayload = Partial<CreateProjectPayload> & {
  removeMediaIds?: string[];
  /** Kosongkan presentasi tersimpan (diabaikan bila berkas baru dikirim). */
  removePresentation?: boolean;
  primaryMediaId?: string;
};

type TypeImageUpload = { variantIndex: number; file: File };
type TypeVariantImageUpload = { variantIndex: number; typeVariantIndex: number; file: File };

export interface ProjectFilters {
  page: number;
  limit: number;
  search?: string;
  isActive?: boolean;
}

export const errorMessage = (error: unknown, fallback: string) => {
  const rawMessage =
    (error as AxiosError<{ error?: string }>)?.response?.data?.error ||
    (error instanceof Error ? error.message : fallback);
  const normalized = rawMessage.toLocaleLowerCase("id-ID");

  if (
    normalized.includes("database") ||
    normalized.includes("mysql") ||
    normalized.includes("prisma") ||
    normalized.includes("p1001") ||
    normalized.includes("econnrefused")
  ) {
    return "Layanan data sedang tidak tersedia. Silakan coba lagi beberapa saat.";
  }

  if (
    normalized.includes("network error") ||
    normalized.includes("failed to fetch") ||
    normalized.includes("timeout")
  ) {
    return "Koneksi ke layanan sedang bermasalah. Periksa koneksi Anda lalu coba lagi.";
  }

  return (
    rawMessage.replace(/\s*kode laporan:\s*[^.]+\.?/gi, "").trim() || fallback
  );
};

/** Semua proyek (semua halaman) untuk pilihan dropdown; bentuk respons sama dengan useProjects. */
export function useAllProjects(filters: { isActive?: boolean } = {}) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["projects", user?.tenantId, "all", filters],
    queryFn: async () => {
      const params = { limit: 100, ...(filters.isActive === undefined ? {} : { isActive: filters.isActive }) };
      const first = (await api.get<ProjectList>("/api/products", { params: { ...params, page: 1 } })).data;
      const rest = await Promise.all(
        Array.from({ length: Math.max(0, first.meta.totalPages - 1) }, (_, index) =>
          api.get<ProjectList>("/api/products", { params: { ...params, page: index + 2 } }).then((response) => response.data.data),
        ),
      );
      return { ...first, data: [...first.data, ...rest.flat()] };
    },
    enabled: !!user,
    retry: false,
  });
}

export function useProjects(filters: ProjectFilters) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["projects", user?.tenantId, filters],
    queryFn: async () => {
      const { search, isActive, ...rest } = filters;
      const response = await api.get<ProjectList>("/api/products", {
        params: {
          ...rest,
          ...(search ? { search } : {}),
          ...(isActive === undefined ? {} : { isActive }),
        },
      });
      return response.data;
    },
    enabled: !!user,
    placeholderData: (previous) => previous,
    retry: false,
  });
}

export function useProject(id: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["project", user?.tenantId, id],
    queryFn: async () =>
      (await api.get<ProjectDetail>(`/api/products/${id}`)).data,
    enabled: !!user && !!id,
  });
}

export function useProjectEditData(id: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["project-edit", user?.tenantId, id],
    queryFn: async () =>
      (await api.get<ProjectEditData>(`/api/products/${id}/edit-data`)).data,
    enabled: !!user && !!id,
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
    // Muat ulang melepas wizard dan menghilangkan isian yang belum disimpan.
    refetchOnReconnect: false,
  });
}

/** Simpan seluruh wizard termasuk record cover dalam satu transaksi backend. */
export function useCreateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      payload,
      covers,
      typeImages,
      typeVariantImages,
      siteplan,
      presentation,
    }: {
      payload: CreateProjectPayload;
      covers: File[];
      typeImages: TypeImageUpload[];
      typeVariantImages: TypeVariantImageUpload[];
      siteplan?: File;
      presentation?: File;
    }) => {
      if (covers.length === 0 && typeImages.length === 0 && typeVariantImages.length === 0 && !siteplan && !presentation)
        return (await api.post<ProjectDetail>("/api/products", payload)).data;
      const form = new FormData();
      form.append("payload", JSON.stringify(payload));
      form.append(
        "typeImageIndexes",
        JSON.stringify(typeImages.map((image) => image.variantIndex)),
      );
      for (const file of covers) {
        form.append("covers", file);
      }
      for (const image of typeImages) form.append("typeImages", image.file);
      form.append(
        "typeVariantImageIndexes",
        JSON.stringify(typeVariantImages.map((image) => [image.variantIndex, image.typeVariantIndex])),
      );
      for (const image of typeVariantImages) form.append("typeVariantImages", image.file);
      if (siteplan) form.append("siteplan", siteplan);
      if (presentation) form.append("presentation", presentation);
      return (await api.post<ProjectDetail>("/api/products", form)).data;
    },
    onSuccess: () => {
      invalidateProductData(queryClient);
      toast.success("Proyek berhasil disimpan.");
    },
    onError: (error) =>
      toast.error(errorMessage(error, "Gagal menyimpan proyek.")),
  });
}

export function useUpdateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      payload,
      covers,
      typeImages,
      typeVariantImages,
      siteplan,
      presentation,
    }: {
      id: string;
      payload: UpdateProjectPayload;
      covers: File[];
      typeImages: TypeImageUpload[];
      typeVariantImages: TypeVariantImageUpload[];
      siteplan?: File;
      presentation?: File;
    }) => {
      if (covers.length === 0 && typeImages.length === 0 && typeVariantImages.length === 0 && !siteplan && !presentation)
        return (await api.put<ProjectDetail>(`/api/products/${id}`, payload))
          .data;
      const form = new FormData();
      form.append("payload", JSON.stringify(payload));
      form.append(
        "typeImageIndexes",
        JSON.stringify(typeImages.map((image) => image.variantIndex)),
      );
      for (const file of covers) form.append("covers", file);
      for (const image of typeImages) form.append("typeImages", image.file);
      form.append(
        "typeVariantImageIndexes",
        JSON.stringify(typeVariantImages.map((image) => [image.variantIndex, image.typeVariantIndex])),
      );
      for (const image of typeVariantImages) form.append("typeVariantImages", image.file);
      if (siteplan) form.append("siteplan", siteplan);
      if (presentation) form.append("presentation", presentation);
      return (await api.put<ProjectDetail>(`/api/products/${id}`, form)).data;
    },
    onSuccess: () => {
      invalidateProductData(queryClient);
      toast.success("Proyek diperbarui.");
    },
    onError: (error) =>
      toast.error(errorMessage(error, "Gagal memperbarui proyek.")),
  });
}

export function useDeleteProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/api/products/${id}`);
    },
    onSuccess: () => {
      invalidateProductData(queryClient, { deleted: true });
      toast.success("Proyek dihapus.");
    },
    onError: (error) =>
      toast.error(errorMessage(error, "Gagal menghapus proyek.")),
  });
}

export function useProjectMediaAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      mediaId,
      action,
    }: { mediaId: string; action: "primary" | "delete" }) => {
      if (action === "primary")
        await api.patch(`/api/media/${mediaId}`, { isPrimary: true });
      else await api.delete(`/api/media/${mediaId}`);
    },
    onSuccess: () => invalidateProductData(queryClient),
    onError: (error) =>
      toast.error(errorMessage(error, "Gagal memperbarui gambar.")),
  });
}
