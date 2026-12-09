"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { UnderDevelopment } from "@/components/under-development";

/** Halaman awal Cost Management (penggabungan CBS). Isi modul ditambahkan per tahap. */
export default function CostManagementPage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const allowed = Boolean(user?.permissions?.some((permission) => permission.startsWith("cost.")));

  // Tanpa permission Cost Management (mis. Sales), kembali ke halaman utama.
  useEffect(() => {
    if (!isLoading && user && !allowed) router.replace("/");
  }, [allowed, isLoading, router, user]);

  if (!allowed) return null;
  return (
    <UnderDevelopment description="Cost Management untuk proyek konstruksi sedang disiapkan bertahap: master data biaya, proyek konstruksi, WBS & RAB, termin, cost in, cost control, progress monitoring, dan cost report." />
  );
}
