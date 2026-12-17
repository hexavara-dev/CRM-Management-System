"use client";

import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { AuthContext, useAuth } from "@/components/auth/auth-provider";
import { setTemplateScope } from "@/lib/template-scope";

/** Cache data company (role, status, dll.) tidak boleh tercampur antar template; cache Super Admin tetap. */
function clearCompanyQueries(queryClient: QueryClient) {
  queryClient.removeQueries({ predicate: (query) => !String(query.queryKey[0]).startsWith("admin") });
}

/**
 * Menjalankan komponen konfigurasi biasa di dalam company template kategori bisnis:
 * request API membawa header template, dan komponen melihat user sebagai Admin Perusahaan template itu.
 * Pasang dengan key={templateId} agar berganti template selalu memulai cache baru.
 */
export function TemplateScope({ templateId, children }: { templateId: string; children: ReactNode }) {
  const auth = useAuth();
  const queryClient = useQueryClient();
  // Diisi saat render pertama, sebelum query anak berjalan, agar request pertama sudah membawa header.
  useState(() => {
    setTemplateScope(templateId);
    clearCompanyQueries(queryClient);
    return true;
  });
  useEffect(() => {
    setTemplateScope(templateId);
    return () => {
      setTemplateScope(null);
      clearCompanyQueries(queryClient);
    };
  }, [templateId, queryClient]);

  const value = useMemo(
    () => ({
      ...auth,
      user: auth.user ? { ...auth.user, role: "owner", tenantId: templateId, permissions: undefined } : null,
    }),
    [auth, templateId],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
