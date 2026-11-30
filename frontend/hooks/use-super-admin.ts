import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import api from "@/lib/api";
import type { CompanyRole } from "@/lib/roles";

export interface AdminCompany {
  id: string;
  name: string;
  plan: string;
  createdAt: string;
  adminCount: number;
  salesCount: number;
}

export interface AdminCompanyUser {
  id: string;
  name: string | null;
  email: string;
  role: CompanyRole;
  createdAt: string;
}

export interface AdminCompanyDetail extends Omit<AdminCompany, "adminCount" | "salesCount"> {
  users: AdminCompanyUser[];
}

export interface CreateCompanyInput {
  name: string;
  adminName: string;
  adminEmail: string;
  adminPassword: string;
}

export interface CompanyUserInput {
  name: string;
  email: string;
  password: string;
  role: CompanyRole;
}

export type CompanyUserUpdate = Partial<Pick<CompanyUserInput, "name" | "role" | "password">>;

const errorText = (error: unknown, fallback: string) =>
  (error as { response?: { data?: { error?: string } } }).response?.data?.error || fallback;

const KEYS = {
  companies: ["admin-companies"] as const,
  company: (id: string) => ["admin-company", id] as const,
};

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
    mutationFn: async (input: CreateCompanyInput) => (await api.post<AdminCompanyDetail>("/api/admin/companies", input)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: KEYS.companies });
      toast.success("Company berhasil dibuat");
    },
    onError: (error) => toast.error(errorText(error, "Gagal membuat company")),
  });
}

/** Perubahan user memengaruhi detail company dan jumlah admin/sales di daftar company. */
function useCompanyUserMutation<T>(companyId: string, request: (input: T) => Promise<unknown>, success: string, failure: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: KEYS.company(companyId) });
      queryClient.invalidateQueries({ queryKey: KEYS.companies });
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
