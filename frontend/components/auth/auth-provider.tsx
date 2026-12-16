"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { type ActingCompany, clearActingCompany, getActingCompany, setActingCompany } from "@/lib/act-as";
import { useRouter, usePathname } from "next/navigation";
import api from "@/lib/api";
import {
  AuthUser,
  LoginCredentials,
  OnboardData,
  RegisterData,
  AuthResponse,
} from "@/types/auth";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { firstMenuUrl } from "@/components/Sidebar";
import { isCostOnlyPagePath, isCostOnlyRole, isSuperAdminPath, SUPER_ADMIN } from "@/lib/roles";

export interface AuthContextType {
  user: AuthUser | null;
  login: (credentials: LoginCredentials) => Promise<void>;
  onboard: (data: OnboardData) => Promise<void>;
  register: (data: RegisterData) => Promise<void>;
  logout: () => Promise<void>;
  isLoading: boolean;
  /** Company yang sedang dibuka super admin; selama itu `user` tampil sebagai Admin Perusahaan company tersebut. */
  actingCompany: ActingCompany | null;
  /** Akun super admin, termasuk saat sedang membuka company. */
  isSuperAdmin: boolean;
  openCompany: (company: ActingCompany) => void;
  leaveCompany: () => void;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [realUser, setInternalUser] = useState<AuthUser | null>(null);
  const [actingCompany, setActingCompanyState] = useState<ActingCompany | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const realSuperAdmin = realUser?.role === SUPER_ADMIN;
  const acting = realSuperAdmin ? actingCompany : null;
  // Saat membuka company, semua pengecekan role "owner" dan cache per tenant mengikuti company itu.
  const user = useMemo<AuthUser | null>(
    () => (realUser && acting ? { ...realUser, role: "owner", tenantId: acting.id } : realUser),
    [realUser, acting],
  );

  const openCompany = (company: ActingCompany) => {
    setActingCompany(company);
    setActingCompanyState(company);
    queryClient.clear();
    router.push("/");
  };
  const leaveCompany = () => {
    clearActingCompany();
    setActingCompanyState(null);
    queryClient.clear();
    router.push("/admin/companies");
  };

  useEffect(() => {
    const restoreSession = async () => {
      setActingCompanyState(getActingCompany());
      // Remove legacy JavaScript-readable auth cookies. HttpOnly cookies cannot
      // be read or removed by this code and remain managed by the backend.
      document.cookie = "accessToken=; Max-Age=0; path=/";
      document.cookie = "user=; Max-Age=0; path=/";

      try {
        const response = await api.get<AuthUser>("/api/auth/me");
        setInternalUser(response.data);
      } catch {
        setInternalUser(null);
      } finally {
        setIsLoading(false);
      }
    };

    void restoreSession();
  }, []);

  useEffect(() => {
    if (
      !isLoading &&
      !user &&
      pathname !== "/login" &&
      pathname !== "/register"
    ) {
      router.push("/login");
      return;
    }
    if (isLoading || !realUser) return;
    // Halaman CRM untuk super admin hanya saat membuka sebuah company; /admin hanya untuk super admin.
    if (realSuperAdmin && !acting && !isSuperAdminPath(pathname)) router.replace("/admin/companies");
    else if (!realSuperAdmin && pathname.startsWith("/admin")) router.replace("/");
    // Project Manager dan Mandor hanya memakai modul Cost Management.
    else if (isCostOnlyRole(realUser.role) && !isCostOnlyPagePath(pathname)) router.replace("/cost");
    // Tanpa izin Dashboard, arahkan ke menu pertama yang boleh diakses.
    else if (!realSuperAdmin && pathname === "/" && user && !user.permissions?.includes("dashboard.view")) {
      const target = firstMenuUrl(user.role === "owner", user.permissions);
      if (target && target !== "/") router.replace(target);
    }
  }, [user, realUser, realSuperAdmin, acting, isLoading, router, pathname]);

  const loginMutation = useMutation({
    mutationFn: async (credentials: LoginCredentials) => {
      const payload: LoginCredentials = {
        email: credentials.email.trim(),
        password: credentials.password,
      };

      const response = await api.post<AuthResponse>("/api/auth/login", payload);
      return response.data;
    },
    onSuccess: (data) => {
      // Sesi baru selalu mulai dari company sendiri.
      clearActingCompany();
      setActingCompanyState(null);
      setInternalUser(data.user);
      toast.success("Login successful!");

      if (data.user.role === SUPER_ADMIN) {
        router.push("/admin/companies");
        return;
      }

      if (data.user.role === "owner") {
        router.push("/");
        return;
      }

      if (isCostOnlyRole(data.user.role)) {
        router.push("/cost");
        return;
      }

      router.push("/leads");
    },
    onError: (error: unknown) => {
      const err = error as { response?: { data?: { error?: string } } };
      const backendError = err.response?.data?.error;

      if (backendError?.includes("Illegal arguments: string, undefined")) {
        toast.error(
          "Login gagal: akun belum punya password yang valid. Minta admin reset/buat ulang akun.",
        );
        return;
      }

      toast.error(
        backendError || "Login failed. Please check your credentials.",
      );
    },
  });

  const onboardMutation = useMutation({
    mutationFn: async (data: OnboardData) => {
      const response = await api.post<AuthResponse>("/api/auth/onboard", data);
      return response.data;
    },
    onSuccess: (data) => {
      setInternalUser(data.user);
      toast.success("Account created successfully!");
      router.push("/leads");
    },
    onError: (error: unknown) => {
      const err = error as { response?: { data?: { error?: string } } };
      toast.error(err.response?.data?.error || "Failed to create account.");
    },
  });

  const registerMutation = useMutation({
    mutationFn: async (data: RegisterData) => {
      const response = await api.post<AuthResponse>("/api/auth/register", data);
      return response.data;
    },
    onSuccess: () => {
      toast.success("Registration successful!");
      queryClient.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (error: unknown) => {
      const err = error as { response?: { data?: { error?: string } } };
      toast.error(err.response?.data?.error || "Registration failed.");
    },
  });

  const login = async (credentials: LoginCredentials) => {
    await loginMutation.mutateAsync(credentials);
  };

  const onboard = async (data: OnboardData) => {
    await onboardMutation.mutateAsync(data);
  };

  const register = async (data: RegisterData) => {
    await registerMutation.mutateAsync(data);
  };

  const logout = async () => {
    try {
      await api.post("/api/auth/logout");
    } finally {
      clearActingCompany();
      setActingCompanyState(null);
      queryClient.clear();
      setInternalUser(null);
      router.push("/login");
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        login,
        onboard,
        register,
        logout,
        isLoading:
          isLoading ||
          loginMutation.isPending ||
          onboardMutation.isPending ||
          registerMutation.isPending,
        actingCompany: acting,
        isSuperAdmin: realSuperAdmin,
        openCompany,
        leaveCompany,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
