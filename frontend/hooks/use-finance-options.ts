import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import api from "@/lib/api";

/** Rekening & kategori pengeluaran aktif untuk Cost In dan approve Cost Out (/api/cost/finance/options), tanpa saldo. */
export interface FinanceOptions {
  accounts: { id: string; code: string; name: string; type: "KAS" | "BANK"; projectId: string | null }[];
  expenseCategories: { id: string; code: string; name: string }[];
}

/** enabled diisi oleh layar pemakai (mis. hanya saat dialog terbuka). */
export function useFinanceOptions(enabled: boolean) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["finance-options", user?.tenantId],
    queryFn: async () => (await api.get<FinanceOptions>("/api/cost/finance/options")).data,
    enabled: Boolean(enabled && user?.tenantId),
    retry: false,
  });
}

/** Rekening milik proyek ini didahulukan, lalu rekening umum; rekening proyek lain tetap bisa dipilih. */
export function accountOptions(options: FinanceOptions | undefined, projectId?: string) {
  const rows = [...(options?.accounts ?? [])].sort((a, b) => Number(b.projectId === projectId) - Number(a.projectId === projectId));
  return rows.map((row) => ({ value: row.id, label: `${row.code} · ${row.name}` }));
}
