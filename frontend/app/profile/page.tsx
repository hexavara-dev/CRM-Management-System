"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { useAuth } from "@/components/auth/auth-provider";
import { PageHeader } from "@/components/PageHeader";
import { AppSidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { FormInput } from "@/components/ui/form-input";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import api from "@/lib/api";
import { roleLabel } from "@/lib/roles";

const schema = z
  .object({
    currentPassword: z.string().min(1, "Password lama wajib diisi."),
    newPassword: z.string().min(8, "Minimal 8 karakter.").max(128, "Maksimal 128 karakter."),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, { path: ["confirmPassword"], message: "Konfirmasi password tidak sama." })
  .refine((data) => data.newPassword !== data.currentPassword, { path: ["newPassword"], message: "Password baru harus berbeda dari password lama." });
type FormData = z.infer<typeof schema>;

export default function ProfilePage() {
  const { user } = useAuth();
  const form = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });
  const change = useMutation({
    mutationFn: (data: FormData) =>
      api.put("/api/auth/me/password", { currentPassword: data.currentPassword, newPassword: data.newPassword }),
    onSuccess: () => {
      toast.success("Password berhasil diganti");
      form.reset();
    },
    onError: (error) =>
      toast.error((error as { response?: { data?: { error?: string } } }).response?.data?.error || "Gagal mengganti password"),
  });

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <PageHeader title="Profil" />
        <main className="grid max-w-3xl gap-4 p-4">
          <section className="rounded-xl border border-[#E4E4E7] p-4">
            <h2 className="mb-3 text-base font-semibold">Informasi Akun</h2>
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              {[
                ["Nama", user?.name || "-"],
                ["Email", user?.email || "-"],
                ["Role", roleLabel(user?.role)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="break-all font-medium text-[#1f1f1f]">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="rounded-xl border border-[#E4E4E7] p-4">
            <h2 className="text-base font-semibold">Ganti Password</h2>
            <p className="mb-4 text-sm text-muted-foreground">Masukkan password lama, lalu password baru minimal 8 karakter.</p>
            <FormProvider {...form}>
              <form onSubmit={form.handleSubmit((data) => change.mutate(data))} className="grid gap-4 sm:max-w-sm">
                <FormInput name="currentPassword" label="Password Lama" type="password" autoComplete="current-password" />
                <FormInput name="newPassword" label="Password Baru" type="password" autoComplete="new-password" />
                <FormInput name="confirmPassword" label="Konfirmasi Password Baru" type="password" autoComplete="new-password" />
                <Button type="submit" disabled={change.isPending} className="w-fit">
                  {change.isPending ? "Menyimpan..." : "Simpan Password"}
                </Button>
              </form>
            </FormProvider>
          </section>
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
