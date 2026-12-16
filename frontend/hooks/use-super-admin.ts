import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import api from "@/lib/api";
import type { CompanyRole } from "@/lib/roles";

/** Identitas dan informasi dasar company. */
export interface CompanyProfile {
  email: string | null;
  phone: string | null;
  address: string | null;
}

export interface AdminCompany extends CompanyProfile {
  id: string;
  name: string;
  plan: string;
  logoUrl: string | null;
  isActive: boolean;
  createdAt: string;
  adminCount: number;
  salesCount: number;
  businessCategory: { id: string; name: string } | null;
}

export interface AdminCompanyUser {
  id: string;
  name: string | null;
  email: string;
  role: CompanyRole;
  isActive: boolean;
  createdAt: string;
}

export interface AdminCompanyDetail extends Omit<AdminCompany, "adminCount" | "salesCount"> {
  users: AdminCompanyUser[];
}

export interface CreateCompanyInput extends Partial<CompanyProfile> {
  name: string;
  adminName: string;
  adminEmail: string;
  adminPassword: string;
  businessCategoryId?: string;
}

export type CompanyUpdateInput = Partial<CompanyProfile> & { name?: string; isActive?: boolean };

export interface CompanyUserInput {
  name: string;
  email: string;
  password: string;
  role: CompanyRole;
  isActive?: boolean;
}

export type CompanyUserUpdate = Partial<Pick<CompanyUserInput, "name" | "role" | "password">> & { isActive?: boolean };

const errorText = (error: unknown, fallback: string) =>
  (error as { response?: { data?: { error?: string } } }).response?.data?.error || fallback;

const KEYS = {
  companies: ["admin-companies"] as const,
  company: (id: string) => ["admin-company", id] as const,
  users: ["admin-users"] as const,
  categories: ["admin-business-categories"] as const,
};

export interface AdminUserListItem extends AdminCompanyUser {
  company: { id: string; name: string };
}

export interface AdminUserFilter {
  page: number;
  limit: number;
  search?: string;
  companyId?: string;
  role?: CompanyRole;
  status?: "active" | "inactive";
}

export interface AdminUserList {
  data: AdminUserListItem[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

/** Fetch hanya untuk super admin agar user lain tidak memicu 403. */
function useIsSuperAdmin() {
  return useAuth().isSuperAdmin;
}

export function useAdminCompanies() {
  const enabled = useIsSuperAdmin();
  return useQuery({
    queryKey: KEYS.companies,
    queryFn: async () => (await api.get<{ data: AdminCompany[] }>("/api/admin/companies")).data.data,
    enabled,
  });
}

/** Semua user Admin Perusahaan dan Sales lintas company. */
export function useAdminUsers(filter: AdminUserFilter) {
  const enabled = useIsSuperAdmin();
  return useQuery({
    queryKey: [...KEYS.users, filter],
    queryFn: async () => (await api.get<AdminUserList>("/api/admin/users", { params: filter })).data,
    enabled,
    placeholderData: (previous) => previous,
  });
}

export function useAdminCompany(companyId: string) {
  const enabled = useIsSuperAdmin() && Boolean(companyId);
  return useQuery({
    queryKey: KEYS.company(companyId),
    queryFn: async () => (await api.get<AdminCompanyDetail>(`/api/admin/companies/${companyId}`)).data,
    enabled,
  });
}

export function useCreateCompany() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ logo, ...input }: CreateCompanyInput & { logo?: File | null }) => {
      const company = (await api.post<AdminCompanyDetail>("/api/admin/companies", input)).data;
      if (logo) {
        const form = new FormData();
        form.append("logo", logo);
        // Company sudah tersimpan; logo yang gagal dapat diunggah ulang dari Edit Company.
        await api.post(`/api/admin/companies/${company.id}/logo`, form).catch((error) =>
          toast.error(errorText(error, "Company dibuat, tetapi logo gagal diunggah. Unggah ulang dari Edit Company.")),
        );
      }
      return company;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: KEYS.companies });
      toast.success("Company berhasil dibuat");
    },
    onError: (error) => toast.error(errorText(error, "Gagal membuat company")),
  });
}

/** Perubahan company memengaruhi daftar company, detail company, dan nama company di User Management. */
function useCompanyMutation<T>(companyId: string, request: (input: T) => Promise<unknown>, success: string, failure: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: KEYS.company(companyId) });
      queryClient.invalidateQueries({ queryKey: KEYS.companies });
      queryClient.invalidateQueries({ queryKey: KEYS.users });
      toast.success(success);
    },
    onError: (error) => toast.error(errorText(error, failure)),
  });
}

export function useUpdateCompany(companyId: string) {
  return useCompanyMutation(
    companyId,
    (input: CompanyUpdateInput) => api.put(`/api/admin/companies/${companyId}`, input),
    "Company berhasil diperbarui",
    "Gagal memperbarui company",
  );
}

export function useUploadCompanyLogo(companyId: string) {
  return useCompanyMutation(
    companyId,
    (file: File) => {
      const form = new FormData();
      form.append("logo", file);
      return api.post(`/api/admin/companies/${companyId}/logo`, form);
    },
    "Logo berhasil diperbarui",
    "Gagal mengunggah logo",
  );
}

export function useRemoveCompanyLogo(companyId: string) {
  return useCompanyMutation(
    companyId,
    () => api.delete(`/api/admin/companies/${companyId}/logo`),
    "Logo berhasil dihapus",
    "Gagal menghapus logo",
  );
}

/** Perubahan user memengaruhi detail company, jumlah admin/sales di daftar company, dan daftar User Management. */
function useCompanyUserMutation<T>(companyId: string, request: (input: T) => Promise<unknown>, success: string, failure: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: KEYS.company(companyId) });
      queryClient.invalidateQueries({ queryKey: KEYS.companies });
      queryClient.invalidateQueries({ queryKey: KEYS.users });
      toast.success(success);
    },
    onError: (error) => toast.error(errorText(error, failure)),
  });
}

export function useCreateCompanyUser(companyId: string) {
  return useCompanyUserMutation(
    companyId,
    (input: CompanyUserInput) => api.post(`/api/admin/companies/${companyId}/users`, input),
    "User berhasil ditambahkan",
    "Gagal menambahkan user",
  );
}

export function useUpdateCompanyUser(companyId: string) {
  return useCompanyUserMutation(
    companyId,
    ({ userId, ...input }: CompanyUserUpdate & { userId: string }) => api.put(`/api/admin/companies/${companyId}/users/${userId}`, input),
    "User berhasil diperbarui",
    "Gagal memperbarui user",
  );
}

export function useDeleteCompanyUser(companyId: string) {
  return useCompanyUserMutation(
    companyId,
    (userId: string) => api.delete(`/api/admin/companies/${companyId}/users/${userId}`),
    "User berhasil dihapus",
    "Gagal menghapus user",
  );
}

export interface BusinessCategory {
  id: string;
  name: string;
  description: string | null;
  templateCompanyId: string;
  companyCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessCategoryInput {
  name: string;
  description: string | null;
}

export function useBusinessCategories() {
  const enabled = useIsSuperAdmin();
  return useQuery({
    queryKey: KEYS.categories,
    queryFn: async () => (await api.get<{ data: BusinessCategory[] }>("/api/admin/business-categories")).data.data,
    enabled,
  });
}

/** Perubahan kategori memengaruhi daftar kategori dan label kategori di daftar company. */
function useCategoryMutation<T>(request: (input: T) => Promise<unknown>, success: string, failure: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: KEYS.categories });
      queryClient.invalidateQueries({ queryKey: KEYS.companies });
      toast.success(success);
    },
    onError: (error) => toast.error(errorText(error, failure)),
  });
}

export function useCreateBusinessCategory() {
  return useCategoryMutation(
    (input: BusinessCategoryInput) => api.post("/api/admin/business-categories", input),
    "Kategori bisnis berhasil dibuat",
    "Gagal membuat kategori bisnis",
  );
}

export function useUpdateBusinessCategory() {
  return useCategoryMutation(
    ({ id, ...input }: BusinessCategoryInput & { id: string }) => api.put(`/api/admin/business-categories/${id}`, input),
    "Kategori bisnis berhasil diperbarui",
    "Gagal memperbarui kategori bisnis",
  );
}

export function useDeleteBusinessCategory() {
  return useCategoryMutation(
    (id: string) => api.delete(`/api/admin/business-categories/${id}`),
    "Kategori bisnis berhasil dihapus",
    "Gagal menghapus kategori bisnis",
  );
}