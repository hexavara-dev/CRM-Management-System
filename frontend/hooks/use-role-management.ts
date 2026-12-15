import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import api from "@/lib/api";
import { hasPermission } from "@/lib/permissions";

export interface RolePermission {
  id: string;
  code: string;
  name: string;
  module: string;
  feature: string;
  description: string | null;
}

export interface ManagedRole {
  id: string;
  code: string;
  name: string;
  description: string | null;
  permissionIds: string[];
  permissions?: RolePermission[];
  isSystem: boolean;
}

export interface RoleInput {
  name: string;
  description: string;
  permissionIds: string[];
}

const ROLE_KEY = ["role-management"] as const;

function errorMessage(error: unknown, fallback: string) {
  return (error as { response?: { data?: { error?: string } } }).response?.data?.error || fallback;
}

/**
 * Role & permission company. Tanpa companyId: company aktif (Admin Perusahaan).
 * Dengan companyId: rute Super Admin untuk company tersebut.
 */
export function useRoleManagement(companyId?: string) {
  const { user, isSuperAdmin } = useAuth();
  const enabled = companyId ? isSuperAdmin : user?.role === "owner" && hasPermission(user, "roles.view");
  const base = companyId ? `/api/admin/companies/${companyId}/roles` : "/api/roles";
  const permissionsUrl = companyId ? "/api/admin/permissions" : "/api/roles/permissions";
  const scope = companyId ?? "current";
  const queryClient = useQueryClient();
  const roles = useQuery({
    queryKey: [...ROLE_KEY, scope, "roles"],
    queryFn: async () => (await api.get<{ data: ManagedRole[] }>(base)).data.data,
    enabled,
    refetchOnMount: "always",
  });
  const permissions = useQuery({
    queryKey: [...ROLE_KEY, scope, "permissions"],
    queryFn: async () => (await api.get<{ data: RolePermission[] }>(permissionsUrl)).data.data,
    enabled,
    refetchOnMount: "always",
  });
  // Permission role memengaruhi akses efektif user, jadi cache Access Control ikut diperbarui.
  const invalidate = () =>
    Promise.all([queryClient.invalidateQueries({ queryKey: ROLE_KEY }), queryClient.invalidateQueries({ queryKey: ["access-control"] })]);
  const create = useMutation({
    mutationFn: async (input: RoleInput) => (await api.post<ManagedRole>(base, input)).data,
    onSuccess: () => { void invalidate(); toast.success("Role berhasil dibuat"); },
    onError: (error) => toast.error(errorMessage(error, "Gagal membuat role")),
  });
  const update = useMutation({
    mutationFn: async ({ roleId, ...input }: RoleInput & { roleId: string }) => (await api.put<ManagedRole>(`${base}/${roleId}`, input)).data,
    onSuccess: () => { void invalidate(); toast.success("Role berhasil diperbarui"); },
    onError: (error) => toast.error(errorMessage(error, "Gagal memperbarui role")),
  });
  const remove = useMutation({
    mutationFn: async (roleId: string) => api.delete(`${base}/${roleId}`),
    onSuccess: () => { void invalidate(); toast.success("Role berhasil dihapus"); },
    onError: (error) => toast.error(errorMessage(error, "Gagal menghapus role")),
  });
  return { roles, permissions, create, update, remove };
}
