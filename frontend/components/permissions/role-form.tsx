"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { hasPermission } from "@/lib/permissions";
import { PermissionMatrix } from "@/components/permissions/permission-matrix";
import { Button } from "@/components/ui/button";
import { useRoleManagement } from "@/hooks/use-role-management";

/**
 * Halaman tambah/edit role. roleId "new" = role baru.
 * Tanpa companyId: company aktif; dengan companyId: dikelola Super Admin.
 */
export function RoleForm({ roleId, companyId, backHref }: { roleId: string; companyId?: string; backHref: string }) {
  const router = useRouter();
  const { user } = useAuth();
  const { roles, permissions, create, update } = useRoleManagement(companyId);
  const isNew = roleId === "new";
  const editing = isNew ? null : ((roles.data ?? []).find((role) => role.id === roleId) ?? null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [permissionIds, setPermissionIds] = useState<Set<string>>(new Set());
  const [loadedId, setLoadedId] = useState<string | null>(null);

  // Isi form sekali saat data role tersedia, agar refetch tidak menimpa perubahan yang belum disimpan.
  useEffect(() => {
    if (!editing || loadedId === editing.id) return;
    setName(editing.name);
    setDescription(editing.description ?? "");
    setPermissionIds(new Set(editing.permissionIds));
    setLoadedId(editing.id);
  }, [editing, loadedId]);

  // Super Admin selalu boleh mengelola; Admin Perusahaan butuh permission roles.manage.
  const readOnly = !companyId && !hasPermission(user, "roles.manage");
  const saving = create.isPending || update.isPending;
  const duplicateName =
    Boolean(name.trim()) &&
    (roles.data ?? []).some((role) => role.id !== editing?.id && role.name.trim().toLocaleLowerCase() === name.trim().toLocaleLowerCase());

  const submit = async () => {
    const input = { name: name.trim(), description: description.trim(), permissionIds: [...permissionIds] };
    if (readOnly || !input.name || input.permissionIds.length === 0) return;
    try {
      if (editing) await update.mutateAsync({ roleId: editing.id, ...input });
      else await create.mutateAsync(input);
      router.push(backHref);
    } catch {
      // Toast ditangani mutation; form tetap terbuka.
    }
  };

  const title = isNew ? "Tambah Role" : readOnly ? "Lihat Role" : "Edit Role";

  if (roles.isLoading || permissions.isLoading) {
    return <div className="rounded-xl border border-dashed border-[#E4E4E7] py-16 text-center text-sm text-muted-foreground">Memuat role...</div>;
  }
  if (roles.isError || permissions.isError) {
    return <div className="rounded-xl border border-dashed border-[#D64545]/40 py-16 text-center text-sm text-[#D64545]">Gagal memuat role dan permission.</div>;
  }
  if (!isNew && !editing) {
    return (
      <div className="rounded-xl border border-dashed border-[#E4E4E7] py-16 text-center text-sm text-muted-foreground">
        Role tidak ditemukan.{" "}
        <Link href={backHref} className="font-medium text-[#1980C0] hover:underline">Kembali ke daftar role</Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start gap-3">
        <Button asChild variant="outline" size="icon" aria-label="Kembali ke daftar role">
          <Link href={backHref}><ArrowLeft className="size-4" /></Link>
        </Button>
        <div>
          <h2 className="text-lg font-semibold">{title}{editing ? `: ${editing.name}` : ""}</h2>
          <p className="text-sm text-muted-foreground">
            {readOnly ? "Anda hanya dapat melihat role ini." : "Tentukan nama role dan permission yang dimiliki role ini."}
          </p>
        </div>
      </div>

      <section className="grid gap-4 rounded-xl border border-[#E4E4E7] bg-white p-4 sm:p-5 md:grid-cols-2">
        <label className="grid content-start gap-2 text-sm font-medium">
          <span>Nama Role <span className="text-[#D64545]">*</span></span>
          <input value={name} onChange={(event) => setName(event.target.value)} disabled={readOnly || editing?.isSystem} aria-invalid={duplicateName} className={`h-10 rounded-lg border px-3 text-sm font-normal outline-none focus:border-[#1980C0] disabled:bg-muted ${duplicateName ? "border-[#D64545]" : ""}`} placeholder="Contoh: Sales Senior" />
          {duplicateName && <span className="text-sm font-normal text-[#D64545]">Nama role sudah digunakan.</span>}
        </label>
        <label className="grid content-start gap-2 text-sm font-medium">
          Deskripsi
          <textarea value={description} onChange={(event) => setDescription(event.target.value)} disabled={readOnly || editing?.isSystem} className="min-h-10 rounded-lg border px-3 py-2 text-sm font-normal outline-none focus:border-[#1980C0] disabled:bg-muted" rows={2} placeholder="Jelaskan tanggung jawab role" />
        </label>
      </section>

      <section className="space-y-3">
        <p className="text-base font-semibold">Permission <span className="text-[#D64545]">*</span></p>
        <PermissionMatrix permissions={permissions.data ?? []} value={permissionIds} onChange={setPermissionIds} disabled={readOnly} />
      </section>

      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center justify-end gap-2 border-t bg-background px-4 py-3 sm:-mx-6 sm:px-6">
        <span className="mr-auto text-sm text-muted-foreground">{permissionIds.size} permission dipilih</span>
        <Button asChild variant="outline"><Link href={backHref}>{readOnly ? "Kembali" : "Batal"}</Link></Button>
        {!readOnly && (
          <Button type="button" onClick={submit} disabled={!name.trim() || duplicateName || permissionIds.size === 0 || saving} className="bg-[#1980C0] text-white hover:bg-[#166ea6]">
            {saving ? "Menyimpan..." : "Simpan"}
          </Button>
        )}
      </div>
    </div>
  );
}
