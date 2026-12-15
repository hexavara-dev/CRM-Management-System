import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import api from "@/lib/api";
import { hasPermission } from "@/lib/permissions";

export interface AccessControlUser {
  id: string;
  name: string | null;
  email: string;
  role: string;
  isActive: boolean;
}

export interface AccessPermission {
  id: string;
  code: string;
  name: string;
  module: string;
  feature: string;
  description: string | null;
}

export interface UserAccessData {
  user: AccessControlUser;
  role: { id: string; code: string; name: string } | null;
  permissions: AccessPermission[];
  rolePermissionIds: string[];
  overrides: { permissionId: string; isAllowed: boolean }[];
  effectivePermissionIds: string[];
}

const ACCESS_KEY = ["access-control"] as const;

function errorMessage(error: unknown, fallback: string) {
  return (error as { response?: { data?: { error?: string } } }).response?.data?.error || fallback;
}

/** Tanpa companyId: company aktif (Admin Perusahaan). Dengan companyId: rute Super Admin. */
function useAccessScope(companyId?: string) {
  const { user, isSuperAdmin } = useAuth();
  return {
    enabled: companyId ? isSuperAdmin : user?.role === "owner" && hasPermission(user, "access-control.view"),
    base: companyId ? `/api/admin/companies/${companyId}/access-control/users` : "/api/access-control/users",
    scope: companyId ?? "current",
  };
}

export function useAccessControlUsers(companyId?: string) {
  const { enabled, base, scope } = useAccessScope(companyId);
  return useQuery({
    queryKey: [...ACCESS_KEY, scope, "users"],
    queryFn: async () => (await api.get<{ data: AccessControlUser[] }>(base)).data.data,
    enabled,
    refetchOnMount: "always",
  });
}

export function useUserAccess(userId: string, companyId?: string) {
  const { enabled, base, scope } = useAccessScope(companyId);
  return useQuery({
    queryKey: [...ACCESS_KEY, scope, "user", userId],
    queryFn: async () => (await api.get<UserAccessData>(`${base}/${userId}`)).data,
    enabled: enabled && Boolean(userId),
    refetchOnMount: "always",
  });
}

export function useSaveUserAccess(userId: string, companyId?: string) {
  const { base, scope } = useAccessScope(companyId);
  const queryClient = useQueryClient();
  const key = [...ACCESS_KEY, scope, "user", userId];
  const save = useMutation({
    mutationFn: async (permissionIds: string[]) => (await api.put<UserAccessData>(`${base}/${userId}`, { permissionIds })).data,
    onSuccess: (data) => {
      queryClient.setQueryData(key, data);
      toast.success("Permission user berhasil disimpan");
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal menyimpan permission user")),
  });
  const reset = useMutation({
    mutationFn: async () => (await api.delete<UserAccessData>(`${base}/${userId}/overrides`)).data,
    onSuccess: (data) => {
      queryClient.setQueryData(key, data);
      toast.success("Akses user kembali mengikuti role");
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal mengembalikan akses ke role")),
  });
  return { save, reset };
}
