"use client";

import { useMemo, useState } from "react";
import { KeyRound, Layers3, Pencil, Plus, ShieldCheck, Trash2, UsersRound } from "lucide-react";
import { AppSidebar } from "@/components/Sidebar";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { useRoleManagement, type ManagedRole, type RolePermission } from "@/hooks/use-role-management";

function groupedPermissions(permissions: RolePermission[]) {
  const grouped = new Map<string, Map<string, RolePermission[]>>();
  for (const permission of permissions) {
    const features = grouped.get(permission.module) ?? new Map<string, RolePermission[]>();
    const items = features.get(permission.feature) ?? [];
    items.push(permission);
    features.set(permission.feature, items);
    grouped.set(permission.module, features);
  }
  return [...grouped.entries()].map(([module, features]) => ({ module, features: [...features.entries()] }));
}

export default function RoleManagementPage() {
  const { user } = useAuth();
  const { roles, permissions, create, update, remove } = useRoleManagement();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ManagedRole | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [permissionIds, setPermissionIds] = useState<Set<string>>(new Set());
  const grouped = useMemo(() => groupedPermissions(permissions.data ?? []), [permissions.data]);
  const moduleCount = new Set((permissions.data ?? []).map((item) => item.module)).size;
  const duplicateName = Boolean(name.trim()) && (roles.data ?? []).some((role) => role.id !== editing?.id && role.name.trim().toLocaleLowerCase() === name.trim().toLocaleLowerCase());

  const openCreate = () => {
    setEditing(null);
    setName("");
    setDescription("");
    setPermissionIds(new Set());
    setDialogOpen(true);
  };

  const openEdit = (role: ManagedRole) => {
    setEditing(role);
    setName(role.name);
    setDescription(role.description ?? "");
    setPermissionIds(new Set(role.permissionIds));
    setDialogOpen(true);
  };

  const toggle = (id: string, checked: boolean) => {
    setPermissionIds((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const submit = async () => {
    const input = { name: name.trim(), description: description.trim(), permissionIds: [...permissionIds] };
    if (!input.name || input.permissionIds.length === 0) return;
    if (editing) await update.mutateAsync({ roleId: editing.id, ...input });
    else await create.mutateAsync(input);
    setDialogOpen(false);
  };

  if (user?.role !== "owner") return null;

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <header className="flex h-16 shrink-0 items-center gap-2 border-b px-4">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-2 h-8 !self-center" />
          <div className="flex flex-1 items-center justify-between gap-3">
            <div><h1 className="text-lg font-semibold">Role Management</h1><p className="text-xs text-muted-foreground">Kelola role dan permission dalam company.</p></div>
            <Button type="button" onClick={openCreate} className="bg-[#1980C0] text-white hover:bg-[#166ea6]"><Plus className="size-4" />Tambah Role</Button>
          </div>
        </header>

        <main className="flex flex-1 flex-col gap-4 overflow-y-auto p-4 sm:p-6">
          <section className="grid gap-3 sm:grid-cols-3">
            <Card size="sm"><CardContent className="flex items-center gap-3"><div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#E5F1FA] text-[#1980C0]"><UsersRound className="size-6" /></div><div><p className="text-xs text-muted-foreground">Role</p><p className="text-xl font-semibold">{roles.data?.length ?? 0}</p><p className="text-xs text-muted-foreground">System dan custom role</p></div></CardContent></Card>
            <Card size="sm"><CardContent className="flex items-center gap-3"><div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#F1EAFE] text-[#7C3AED]"><KeyRound className="size-6" /></div><div><p className="text-xs text-muted-foreground">Permission</p><p className="text-xl font-semibold">{permissions.data?.length ?? 0}</p><p className="text-xs text-muted-foreground">Hak akses fitur sistem</p></div></CardContent></Card>
            <Card size="sm"><CardContent className="flex items-center gap-3"><div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#E8F5EC] text-[#2E8B57]"><Layers3 className="size-6" /></div><div><p className="text-xs text-muted-foreground">Modul</p><p className="text-xl font-semibold">{moduleCount}</p><p className="text-xs text-muted-foreground">Cakupan area aplikasi</p></div></CardContent></Card>
          </section>

          <Separator />

          <div>
            <h2 className="text-base font-semibold">Daftar Role</h2>
            <p className="mt-1 text-sm text-muted-foreground">Kelola role dan permission yang digunakan oleh user dalam company.</p>
          </div>

          {roles.isLoading || permissions.isLoading ? (
            <div className="rounded-xl border border-dashed border-[#E4E4E7] py-16 text-center text-sm text-muted-foreground">Memuat role...</div>
          ) : roles.isError || permissions.isError ? (
            <div className="rounded-xl border border-dashed border-[#D64545]/40 py-16 text-center text-sm text-[#D64545]">Gagal memuat role dan permission.</div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {(roles.data ?? []).map((role) => (
                <Card key={role.id}>
                  <CardHeader>
                    <div className="flex items-start justify-between gap-3"><div><CardTitle className="flex items-center gap-2"><ShieldCheck className="size-5 text-[#1980C0]" />{role.name}</CardTitle><CardDescription className="mt-1">{role.description || role.code}</CardDescription></div>{role.isSystem && <span className="rounded-full bg-[#E5F1FA] px-2 py-1 text-xs font-medium text-[#1980C0]">System</span>}</div>
                  </CardHeader>
                  <CardContent className="flex items-center justify-between border-t pt-4"><span className="text-sm text-muted-foreground">{role.permissionIds.length} permission</span><div className="flex gap-1"><Button variant="ghost" size="icon" onClick={() => openEdit(role)} aria-label={`Edit ${role.name}`}><Pencil className="size-4" /></Button>{!role.isSystem && <Button variant="ghost" size="icon" onClick={() => { if (window.confirm(`Hapus role ${role.name}?`)) void remove.mutateAsync(role.id); }} aria-label={`Hapus ${role.name}`}><Trash2 className="size-4 text-red-500" /></Button>}</div></CardContent>
                </Card>
              ))}
            </div>
          )}
        </main>
      </SidebarInset>

      <Dialog open={dialogOpen} onOpenChange={(next) => !create.isPending && !update.isPending && setDialogOpen(next)}>
        <DialogContent className="!w-[calc(100vw-2rem)] !max-w-[1100px] flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b p-6 pb-4 pr-14">
            <DialogTitle className="text-xl">{editing ? "Edit Role" : "Tambah Role"}</DialogTitle>
            <DialogDescription className="text-base">Tentukan nama role dan permission yang dimiliki role ini.</DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto p-6">
            <div className="grid gap-5">
              <label className="grid gap-2 text-base font-medium"><span>Nama Role <span className="text-[#D64545]">*</span></span><input value={name} onChange={(event) => setName(event.target.value)} aria-invalid={duplicateName} className={`h-12 rounded-xl border px-4 text-base font-normal outline-none focus:border-[#1980C0] ${duplicateName ? "border-[#D64545]" : ""}`} placeholder="Contoh: Sales Senior" />{duplicateName && <span className="text-sm font-normal text-[#D64545]">Nama role sudah digunakan.</span>}</label>
              <label className="grid gap-2 text-base font-medium">Deskripsi<textarea value={description} onChange={(event) => setDescription(event.target.value)} className="min-h-28 rounded-xl border px-4 py-3 text-base font-normal outline-none focus:border-[#1980C0]" placeholder="Jelaskan tanggung jawab role" /></label>
              <div className="space-y-4">
                <p className="text-base font-semibold">Permission <span className="text-[#D64545]">*</span></p>
                {grouped.map(({ module, features }) => (
                  <div key={module} className="space-y-4">
                    <p className="text-base font-semibold text-[#1980C0]">{module}</p>
                    {features.map(([feature, items], featureIndex) => (
                      <div key={`${module}-${feature}`} className="space-y-2">
                        <p className="text-sm font-semibold text-muted-foreground">{feature}</p>
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          {items.map((permission) => (
                            <label key={permission.id} className="flex min-w-0 cursor-pointer items-start gap-3 rounded-xl border bg-[#F8FAFC] p-4">
                              <Checkbox checked={permissionIds.has(permission.id)} onCheckedChange={(value) => toggle(permission.id, value === true)} />
                              <span className="min-w-0 break-words text-base"><span className="block break-words font-medium">{permission.name}</span><span className="block break-words text-sm text-muted-foreground">{permission.description || permission.code}</span></span>
                            </label>
                          ))}
                        </div>
                        {featureIndex < features.length - 1 && <Separator className="my-6" />}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter className="m-0 shrink-0 rounded-none border-t bg-background p-4 sm:px-6"><Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Batal</Button><Button type="button" onClick={submit} disabled={!name.trim() || duplicateName || permissionIds.size === 0 || create.isPending || update.isPending} className="bg-[#1980C0] text-white hover:bg-[#166ea6]">{create.isPending || update.isPending ? "Menyimpan..." : "Simpan"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </SidebarProvider>
  );
}
