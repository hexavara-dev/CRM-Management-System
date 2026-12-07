import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import api from "@/lib/api";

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

export function useRoleManagement() {
  const enabled = useAuth().user?.role === "owner";
  const queryClient = useQueryClient();
  const roles = useQuery({
    queryKey: [...ROLE_KEY, "roles"],
    queryFn: async () => (await api.get<{ data: ManagedRole[] }>("/api/roles")).data.data,
    enabled,
    refetchOnMount: "always",
  });
  const permissions = useQuery({
    queryKey: [...ROLE_KEY, "permissions"],
    queryFn: async () => (await api.get<{ data: RolePermission[] }>("/api/roles/permissions")).data.data,
    enabled,
    refetchOnMount: "always",
  });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ROLE_KEY });
  const create = useMutation({
    mutationFn: async (input: RoleInput) => (await api.post<ManagedRole>("/api/roles", input)).data,
    onSuccess: () => { void invalidate(); toast.success("Role berhasil dibuat"); },
    onError: (error) => toast.error(errorMessage(error, "Gagal membuat role")),
  });
  const update = useMutation({
    mutationFn: async ({ roleId, ...input }: RoleInput & { roleId: string }) => (await api.put<ManagedRole>(`/api/roles/${roleId}`, input)).data,
    onSuccess: () => { void invalidate(); toast.success("Role berhasil diperbarui"); },
    onError: (error) => toast.error(errorMessage(error, "Gagal memperbarui role")),
  });
  const remove = useMutation({
    mutationFn: async (roleId: string) => api.delete(`/api/roles/${roleId}`),
    onSuccess: () => { void invalidate(); toast.success("Role berhasil dihapus"); },
    onError: (error) => toast.error(errorMessage(error, "Gagal menghapus role")),
  });
  return { roles, permissions, create, update, remove };
}
