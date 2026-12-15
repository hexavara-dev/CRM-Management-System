"use client";

import { Lock, RotateCcw, Save, ShieldCheck, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { hasPermission } from "@/lib/permissions";
import { PermissionMatrix } from "@/components/permissions/permission-matrix";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAccessControlUsers, useSaveUserAccess, useUserAccess } from "@/hooks/use-access-control";
import { roleLabel } from "@/lib/roles";

const sameIds = (left: Set<string>, right: Set<string>) => left.size === right.size && [...left].every((id) => right.has(id));

/**
 * Akses per user: default mengikuti permission role; centang yang berbeda dari role disimpan sebagai override.
 * Tanpa companyId: company aktif; dengan companyId: dikelola Super Admin.
 */
export function AccessManager({ companyId }: { companyId?: string }) {
  const { user } = useAuth();
  const users = useAccessControlUsers(companyId);
  const [selectedUserId, setSelectedUserId] = useState("");
  const access = useUserAccess(selectedUserId, companyId);
  const { save, reset } = useSaveUserAccess(selectedUserId, companyId);
  const [permissionIds, setPermissionIds] = useState<Set<string>>(new Set());
  const [savedPermissionIds, setSavedPermissionIds] = useState<Set<string>>(new Set());

  // Pilihan user di-reset saat company berganti (halaman Super Admin).
  useEffect(() => setSelectedUserId(""), [companyId]);

  useEffect(() => {
    const firstUser = users.data?.[0];
    if (!selectedUserId && firstUser) setSelectedUserId(firstUser.id);
  }, [selectedUserId, users.data]);

  useEffect(() => {
    if (!access.data) return;
    const next = new Set(access.data.effectivePermissionIds);
    setPermissionIds(next);
    setSavedPermissionIds(new Set(next));
  }, [access.data]);

  const baseline = new Set(access.data?.rolePermissionIds ?? []);
  const overrideCount = access.data?.overrides.length ?? 0;
  const dirty = !sameIds(permissionIds, savedPermissionIds);
  const selectedUser = users.data?.find((item) => item.id === selectedUserId);
  // Super Admin selalu boleh mengelola; Admin Perusahaan butuh permission access-control.manage.
  const locked = !companyId && !hasPermission(user, "access-control.manage");
  const busy = save.isPending || reset.isPending || access.isLoading;

  const saveChanges = async () => {
    try {
      await save.mutateAsync([...permissionIds]);
    } catch {
      // Toast ditangani mutation.
    }
  };

  const resetToRole = async () => {
    if (dirty) {
      // Perubahan yang belum disimpan cukup dibuang ke kondisi role.
      setPermissionIds(new Set(baseline));
      if (overrideCount === 0) return;
    }
    try {
      await reset.mutateAsync();
    } catch {
      // Toast ditangani mutation.
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader className="gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <CardTitle>Pilih Karyawan</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              Akses awal mengikuti role. Ubah centang hanya bila karyawan ini perlu akses berbeda dari role-nya.
            </p>
          </div>
          <div className="w-full sm:w-[360px]">
            <Select value={selectedUserId} onValueChange={setSelectedUserId} disabled={users.isLoading || users.data?.length === 0}>
              <SelectTrigger aria-label="Pilih karyawan" className="w-full">
                <SelectValue placeholder={users.isLoading ? "Memuat karyawan..." : "Pilih karyawan"} />
              </SelectTrigger>
              <SelectContent position="popper">
                {(users.data ?? []).map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.name || item.email} · {roleLabel(item.role)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        {selectedUser && access.data && (
          <CardContent className="flex flex-col gap-3 border-t pt-4 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
              <span className="flex items-center gap-1.5"><UserRound className="size-4 text-[#1980C0]" />{selectedUser.email}</span>
              <span className="flex items-center gap-1.5"><ShieldCheck className="size-4 text-[#7C3AED]" />Role {access.data.role?.name ?? roleLabel(selectedUser.role)}</span>
              <span className={overrideCount > 0 ? "font-medium text-[#B7791F]" : "text-muted-foreground"}>
                {overrideCount > 0 ? `${overrideCount} permission berbeda dari role` : "Mengikuti role sepenuhnya"}
              </span>
            </div>
            {locked ? (
              <span className="flex items-center gap-1.5 text-sm text-muted-foreground"><Lock className="size-4" />Anda hanya dapat melihat akses user</span>
            ) : (
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={resetToRole} disabled={busy || (overrideCount === 0 && !dirty)}>
                  <RotateCcw className="size-4" />
                  Kembalikan ke role
                </Button>
                <Button type="button" onClick={saveChanges} disabled={!dirty || busy} className="bg-[#1980C0] text-white hover:bg-[#166ea6]">
                  <Save className="size-4" />
                  {save.isPending ? "Menyimpan..." : "Simpan Perubahan"}
                </Button>
              </div>
            )}
          </CardContent>
        )}
      </Card>

      {users.isLoading || access.isLoading ? (
        <div className="rounded-xl border border-dashed border-[#E4E4E7] py-16 text-center text-sm text-muted-foreground">Memuat permission...</div>
      ) : users.isError || access.isError ? (
        <div className="rounded-xl border border-dashed border-[#D64545]/40 py-16 text-center text-sm text-[#D64545]">Gagal memuat permission. Refresh halaman lalu coba lagi.</div>
      ) : users.data?.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#E4E4E7] py-16 text-center text-sm text-muted-foreground">Belum ada karyawan yang dapat diatur.</div>
      ) : access.data ? (
        <PermissionMatrix permissions={access.data.permissions} value={permissionIds} onChange={setPermissionIds} baseline={baseline} disabled={locked} />
      ) : null}
    </div>
  );
}
