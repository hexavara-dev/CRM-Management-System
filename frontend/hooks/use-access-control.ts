import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import api from "@/lib/api";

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

export function useAccessControlUsers() {
  const enabled = useAuth().user?.role === "owner";
  return useQuery({
    queryKey: [...ACCESS_KEY, "users"],
    queryFn: async () => (await api.get<{ data: AccessControlUser[] }>("/api/access-control/users")).data.data,
    enabled,
    refetchOnMount: "always",
  });
}

export function useUserAccess(userId: string) {
  const enabled = useAuth().user?.role === "owner" && Boolean(userId);
  return useQuery({
    queryKey: [...ACCESS_KEY, "user", userId],
    queryFn: async () => (await api.get<UserAccessData>(`/api/access-control/users/${userId}`)).data,
    enabled,
    refetchOnMount: "always",
  });
}

export function useSaveUserAccess(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (permissionIds: string[]) =>
      (await api.put<UserAccessData>(`/api/access-control/users/${userId}`, { permissionIds })).data,
    onSuccess: (data) => {
      queryClient.setQueryData([...ACCESS_KEY, "user", userId], data);
      toast.success("Permission user berhasil disimpan");
    },
    onError: (error) => toast.error(errorMessage(error, "Gagal menyimpan permission user")),
  });
}
