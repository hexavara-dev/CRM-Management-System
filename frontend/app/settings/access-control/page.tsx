"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Save, ShieldCheck, UserRound } from "lucide-react";
import { AppSidebar } from "@/components/Sidebar";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { useAccessControlUsers, useSaveUserAccess, useUserAccess, type AccessPermission } from "@/hooks/use-access-control";
import { roleLabel } from "@/lib/roles";
import { cn } from "@/lib/utils";

function sameIds(left: Set<string>, right: Set<string>) {
  if (left.size !== right.size) return false;
  for (const id of left) if (!right.has(id)) return false;
  return true;
}

function groupedPermissions(permissions: AccessPermission[]) {
  const grouped = new Map<string, Map<string, AccessPermission[]>>();
  for (const permission of permissions) {
    const features = grouped.get(permission.module) ?? new Map<string, AccessPermission[]>();
    const items = features.get(permission.feature) ?? [];
    items.push(permission);
    features.set(permission.feature, items);
    grouped.set(permission.module, features);
  }
  return [...grouped.entries()].map(([module, features]) => ({ module, features: [...features.entries()] }));
}

export default function AccessControlPage() {
  const { user: currentUser } = useAuth();
  const users = useAccessControlUsers();
  const [selectedUserId, setSelectedUserId] = useState("");
  const access = useUserAccess(selectedUserId);
  const save = useSaveUserAccess(selectedUserId);
  const [permissionIds, setPermissionIds] = useState<Set<string>>(new Set());
  const [savedPermissionIds, setSavedPermissionIds] = useState<Set<string>>(new Set());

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

  const dirty = !sameIds(permissionIds, savedPermissionIds);
  const grouped = useMemo(() => groupedPermissions(access.data?.permissions ?? []), [access.data?.permissions]);
  const selectedUser = users.data?.find((item) => item.id === selectedUserId);
  const activeCount = permissionIds.size;
  const totalCount = access.data?.permissions.length ?? 0;
  const roleCount = new Set((users.data ?? []).map((item) => item.role)).size;
  const moduleCount = new Set((access.data?.permissions ?? []).map((item) => item.module)).size;

  const togglePermission = (permissionId: string, checked: boolean) => {
    setPermissionIds((current) => {
      const next = new Set(current);
      if (checked) next.add(permissionId);
      else next.delete(permissionId);
      return next;
    });
  };

  const saveChanges = async () => {
    const result = await save.mutateAsync([...permissionIds]);
    const next = new Set(result.effectivePermissionIds);
    setPermissionIds(next);
    setSavedPermissionIds(new Set(next));
  };

  if (currentUser?.role !== "owner") {
    return (
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset>
          <header className="flex h-16 shrink-0 items-center gap-2 border-b px-4">
            <SidebarTrigger className="-ml-1" />
            <Separator orientation="vertical" className="mr-2 h-8 !self-center" />
            <h1 className="text-lg font-semibold">Access Control</h1>
          </header>
          <main className="p-6"><div className="rounded-xl border border-dashed border-[#E4E4E7] p-10 text-center text-sm text-muted-foreground">Halaman ini hanya dapat diakses oleh Admin Perusahaan.</div></main>
        </SidebarInset>
      </SidebarProvider>
    );
  }

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <header className="flex h-16 shrink-0 items-center gap-2 border-b px-4">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-2 h-8 !self-center" />
          <div>
            <h1 className="text-lg font-semibold">Access Control</h1>
            <p className="text-xs text-muted-foreground">Atur permission khusus untuk setiap karyawan.</p>
          </div>
        </header>

        <main className="flex flex-1 flex-col gap-4 overflow-y-auto p-4 sm:p-6">
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Card size="sm">
              <CardContent className="flex items-center gap-3">
                <div className="rounded-lg bg-[#E5F1FA] p-2 text-[#1980C0]"><UserRound className="size-5" /></div>
                <div><p className="text-xs text-muted-foreground">Karyawan</p><p className="text-xl font-semibold">{users.data?.length ?? 0}</p></div>
              </CardContent>
            </Card>
            <Card size="sm">
              <CardContent className="flex items-center gap-3">
                <div className="rounded-lg bg-[#F1EAFE] p-2 text-[#7C3AED]"><ShieldCheck className="size-5" /></div>
                <div><p className="text-xs text-muted-foreground">Role</p><p className="text-xl font-semibold">{roleCount}</p></div>
              </CardContent>
            </Card>
            <Card size="sm">
              <CardContent className="flex items-center gap-3">
                <div className="rounded-lg bg-[#E8F5EC] p-2 text-[#2E8B57]"><ShieldCheck className="size-5" /></div>
                <div><p className="text-xs text-muted-foreground">Permission Aktif</p><p className="text-xl font-semibold">{activeCount}</p></div>
              </CardContent>
            </Card>
            <Card size="sm">
              <CardContent className="flex items-center gap-3">
                <div className="rounded-lg bg-[#FFF3DE] p-2 text-[#B7791F]"><AlertCircle className="size-5" /></div>
                <div><p className="text-xs text-muted-foreground">Permission / Modul</p><p className="text-xl font-semibold">{totalCount} / {moduleCount}</p></div>
              </CardContent>
            </Card>
          </section>

          <Card>
            <CardHeader className="gap-3 border-b lg:flex-row lg:items-end lg:justify-between">
              <div>
                <CardTitle>Pilih Karyawan</CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">Permission yang diubah hanya berlaku untuk karyawan terpilih.</p>
              </div>
              <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center lg:w-auto">
                <div className="w-full sm:w-[360px]">
                <Select value={selectedUserId} onValueChange={setSelectedUserId} disabled={users.isLoading || users.data?.length === 0}>
                  <SelectTrigger aria-label="Pilih karyawan"><SelectValue placeholder="Pilih karyawan" /></SelectTrigger>
                  <SelectContent>
                    {(users.data ?? []).map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.name || item.email} · {roleLabel(item.role)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                </div>
                {selectedUser && (
                  <Button type="button" onClick={saveChanges} disabled={!dirty || save.isPending || access.isLoading} className="shrink-0 bg-[#1980C0] text-white hover:bg-[#166ea6]">
                    <Save className="size-4" />
                    {save.isPending ? "Menyimpan..." : "Simpan Perubahan"}
                  </Button>
                )}
              </div>
            </CardHeader>
            {selectedUser && (
              <CardContent className="hidden">
                <div>
                  <p className="font-semibold">{selectedUser.name || selectedUser.email}</p>
                  <p className="text-sm text-muted-foreground">{selectedUser.email} · baseline {roleLabel(selectedUser.role)}</p>
                </div>
                <Button type="button" onClick={saveChanges} disabled={!dirty || save.isPending || access.isLoading} className="bg-[#1980C0] text-white hover:bg-[#166ea6]">
                  <Save className="size-4" />
                  {save.isPending ? "Menyimpan..." : "Simpan Perubahan"}
                </Button>
              </CardContent>
            )}
          </Card>

          {users.isLoading || access.isLoading ? (
            <div className="rounded-xl border border-dashed border-[#E4E4E7] py-16 text-center text-sm text-muted-foreground">Memuat permission...</div>
          ) : users.isError || access.isError ? (
            <div className="rounded-xl border border-dashed border-[#D64545]/40 py-16 text-center text-sm text-[#D64545]">Gagal memuat permission. Pastikan sesi Admin Perusahaan masih aktif, lalu refresh halaman.</div>
          ) : users.data?.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E4E4E7] py-16 text-center text-sm text-muted-foreground">Belum ada karyawan yang dapat diatur.</div>
          ) : (
            <div className="space-y-5">
              {grouped.map(({ module, features }) => (
                <Card key={module} className="gap-0">
                  <CardHeader className="border-b">
                    <CardTitle>{module}</CardTitle>
                    <CardDescription>Atur akses fitur dalam modul ini.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4 pt-3">
                    {features.map(([feature, permissions], featureIndex) => (
                      <div key={`${module}-${feature}`} className="space-y-3">
                        <h3 className="text-base font-semibold">{feature}</h3>
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          {permissions.map((permission) => {
                            const checked = permissionIds.has(permission.id);
                            return (
                              <label key={permission.id} className={cn("flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors", checked ? "border-[#1980C0]/40 bg-[#E5F1FA]/60" : "border-transparent bg-[#F8FAFC] hover:border-[#D8E7F2]")}>
                                <Checkbox checked={checked} onCheckedChange={(value) => togglePermission(permission.id, value === true)} aria-label={permission.name} />
                                <span className="min-w-0"><span className="block text-sm font-medium">{permission.name}</span><span className="block text-xs text-muted-foreground">{permission.description || permission.code}</span></span>
                              </label>
                            );
                          })}
                        </div>
                        {featureIndex < features.length - 1 && <Separator />}
                      </div>
                    ))}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
