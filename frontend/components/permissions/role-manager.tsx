"use client";

import { Eye, KeyRound, Layers3, Pencil, Plus, ShieldCheck, Trash2, UsersRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { hasPermission } from "@/lib/permissions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { type ManagedRole, useRoleManagement } from "@/hooks/use-role-management";

/**
 * Daftar role. Tambah/edit membuka halaman `${roleHref}/<roleId>` (`new` untuk role baru).
 * Tanpa companyId: company aktif; dengan companyId: dikelola Super Admin.
 */
export function RoleManager({ companyId, roleHref }: { companyId?: string; roleHref: string }) {
  const { user } = useAuth();
  const { roles, permissions, remove } = useRoleManagement(companyId);
  const [deleting, setDeleting] = useState<ManagedRole | null>(null);
  const moduleCount = new Set((permissions.data ?? []).map((item) => item.module)).size;
  // Super Admin selalu boleh mengelola; Admin Perusahaan butuh permission roles.manage.
  const canManage = Boolean(companyId) || hasPermission(user, "roles.manage");

  return (
    <div className="flex flex-col gap-4">
      <section className="grid gap-3 sm:grid-cols-3">
        <Card size="sm"><CardContent className="flex items-center gap-3"><div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#E5F1FA] text-[#1980C0]"><UsersRound className="size-6" /></div><div><p className="text-xs text-muted-foreground">Role</p><p className="text-xl font-semibold">{roles.data?.length ?? 0}</p><p className="text-xs text-muted-foreground">System dan custom role</p></div></CardContent></Card>
        <Card size="sm"><CardContent className="flex items-center gap-3"><div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#F1EAFE] text-[#7C3AED]"><KeyRound className="size-6" /></div><div><p className="text-xs text-muted-foreground">Permission</p><p className="text-xl font-semibold">{permissions.data?.length ?? 0}</p><p className="text-xs text-muted-foreground">Hak akses fitur sistem</p></div></CardContent></Card>
        <Card size="sm"><CardContent className="flex items-center gap-3"><div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#E8F5EC] text-[#2E8B57]"><Layers3 className="size-6" /></div><div><p className="text-xs text-muted-foreground">Modul</p><p className="text-xl font-semibold">{moduleCount}</p><p className="text-xs text-muted-foreground">Cakupan area aplikasi</p></div></CardContent></Card>
      </section>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Daftar Role</h2>
          <p className="mt-1 text-sm text-muted-foreground">Menu tampil bila permission &quot;Lihat&quot;-nya dicentang pada role user.</p>
        </div>
        {canManage && (
        <Button asChild className="bg-[#1980C0] text-white hover:bg-[#166ea6]">
          <Link href={`${roleHref}/new`}>
            <Plus className="size-4" />
            Tambah Role
          </Link>
        </Button>
        )}
      </div>

      {roles.isLoading || permissions.isLoading ? (
        <div className="rounded-xl border border-dashed border-[#E4E4E7] py-16 text-center text-sm text-muted-foreground">Memuat role...</div>
      ) : roles.isError || permissions.isError ? (
        <div className="rounded-xl border border-dashed border-[#D64545]/40 py-16 text-center text-sm text-[#D64545]">Gagal memuat role dan permission.</div>
      ) : (roles.data ?? []).length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#E4E4E7] py-16 text-center text-sm text-muted-foreground">Belum ada role.</div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {(roles.data ?? []).map((role) => (
            <Card key={role.id}>
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <CardTitle className="flex items-center gap-2"><ShieldCheck className="size-5 text-[#1980C0]" />{role.name}</CardTitle>
                    <CardDescription className="mt-1">{role.description || role.code}</CardDescription>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    {role.isSystem && <span className="rounded-full bg-[#E5F1FA] px-2 py-1 text-xs font-medium text-[#1980C0]">System</span>}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="flex items-center justify-between border-t pt-4">
                <span className="text-sm text-muted-foreground">{role.permissionIds.length} permission</span>
                <div className="flex gap-1">
                  <Button asChild variant="ghost" size="icon" aria-label={`${canManage ? "Edit" : "Lihat"} ${role.name}`}><Link href={`${roleHref}/${role.id}`}>{canManage ? <Pencil className="size-4" /> : <Eye className="size-4" />}</Link></Button>
                  {canManage && !role.isSystem && <Button variant="ghost" size="icon" onClick={() => setDeleting(role)} aria-label={`Hapus ${role.name}`}><Trash2 className="size-4 text-red-500" /></Button>}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <ConfirmModal
        isOpen={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await remove.mutateAsync(deleting.id);
            setDeleting(null);
          } catch {
            // Toast ditangani mutation.
          }
        }}
        title="Hapus role?"
        description={`Role ${deleting?.name ?? ""} akan dihapus. Role yang masih dipakai user tidak dapat dihapus.`}
        loading={remove.isPending}
        confirmLabel="Hapus"
      />
    </div>
  );
}
