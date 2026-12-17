"use client";

import { Building2, ImagePlus, Info, Save, UserRound } from "lucide-react";
import { toast } from "sonner";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo, useRef, useState } from "react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormInput } from "@/components/ui/form-input";
import FormSelect from "@/components/ui/form-select";
import {
  type AdminCompanyDetail,
  type AdminCompanyUser,
  useAdminCompanies,
  useBusinessCategories,
  useCreateCompany,
  useCreateCompanyUser,
  useRemoveCompanyLogo,
  useUpdateCompany,
  useUpdateCompanyUser,
  useUploadCompanyLogo,
} from "@/hooks/use-super-admin";
import { CompanyLogo } from "./company-identity";
import { COMPANY_ROLE_OPTIONS, type CompanyRole, USER_STATUS_OPTIONS } from "@/lib/roles";

// Sama dengan aturan backend: nama maks 150, email valid, password 8-128 karakter.
const name = z.string().trim().min(1, "Wajib diisi.").max(150, "Maksimal 150 karakter.");
const email = z.string().trim().email("Email tidak valid.").max(255, "Maksimal 255 karakter.");
const password = z.string().min(8, "Minimal 8 karakter.").max(128, "Maksimal 128 karakter.");
const role = z.enum(["owner", "member", "project_manager", "mandor"], { message: "Pilih role." });

// Informasi dasar company bersifat opsional; string kosong berarti dikosongkan.
const companyEmail = z.union([z.literal(""), email]);
const phone = z.union([z.literal(""), z.string().trim().regex(/^[0-9+()\-\s]{6,30}$/, "Hanya angka, spasi, +, -, dan tanda kurung (6-30 karakter).")]);
const address = z.string().trim().max(255, "Maksimal 255 karakter.");
const profileFields = { email: companyEmail, phone, address };

const companySchema = z.object({ name, ...profileFields, businessCategoryId: z.string(), adminName: name, adminEmail: email, adminPassword: password });
const companyEditSchema = z.object({ name, ...profileFields, status: z.enum(["active", "inactive"]) });
const userSchema = z.object({
  companyId: z.string().min(1, "Pilih company."),
  name,
  email,
  password,
  role,
  status: z.enum(["active", "inactive"]),
});
const editSchema = z.object({ name, role, status: z.enum(["active", "inactive"]), password: z.union([z.literal(""), password]) });

/** Nilai pilihan "tanpa kategori"; Select tidak menerima value kosong. */
const NO_CATEGORY = "none";

type DialogProps = { open: boolean; onOpenChange: (open: boolean) => void };

/** Email, telepon, dan alamat company (opsional). */
/** Logo company: pratinjau, tombol unggah/ganti, dan hapus. */
function LogoField({ name, logoUrl, busy, uploading, onPick, onRemove }: {
  name: string;
  logoUrl: string | null;
  busy: boolean;
  uploading?: boolean;
  onPick: (file: File) => void;
  onRemove?: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div className="flex items-center gap-4 rounded-xl border border-dashed border-primary/30 bg-neutral-surface p-3">
      <CompanyLogo name={name || "Company"} logoUrl={logoUrl} size="lg" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink">Logo Company</p>
        <p className="text-xs text-ink-tertiary">JPG, PNG, atau WebP, maksimal 10 MB.</p>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        aria-label="Pilih logo company"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          if (file.size > 10 * 1024 * 1024) {
            toast.error("Ukuran logo maksimal 10 MB.");
            return;
          }
          onPick(file);
        }}
      />
      <div className="flex shrink-0 gap-2">
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => fileRef.current?.click()}>
          <ImagePlus className="size-4" />
          {uploading ? "Mengunggah..." : logoUrl ? "Ganti" : "Unggah"}
        </Button>
        {logoUrl && onRemove && (
          <Button type="button" variant="ghost" size="sm" className="text-[#D64545] hover:text-[#D64545]" disabled={busy} onClick={onRemove}>
            Hapus
          </Button>
        )}
      </div>
    </div>
  );
}

function CompanyProfileFields() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormInput name="email" label="Email Company" type="email" placeholder="info@perusahaan.com" />
      <FormInput name="phone" label="Telepon" placeholder="021 1234 5678" />
      <div className="sm:col-span-2">
        <FormInput name="address" label="Alamat" placeholder="Alamat kantor" />
      </div>
    </div>
  );
}

/** Render hanya saat dibuka agar nilai awal selalu sesuai company terbaru. */
export function EditCompanyDialog({ company, onClose }: { company: AdminCompanyDetail; onClose: () => void }) {
  const update = useUpdateCompany(company.id);
  const uploadLogo = useUploadCompanyLogo(company.id);
  const removeLogo = useRemoveCompanyLogo(company.id);
  const form = useForm<z.infer<typeof companyEditSchema>>({
    resolver: zodResolver(companyEditSchema),
    defaultValues: {
      name: company.name,
      email: company.email ?? "",
      phone: company.phone ?? "",
      address: company.address ?? "",
      status: company.isActive ? "active" : "inactive",
    },
  });
  const busy = update.isPending || uploadLogo.isPending || removeLogo.isPending;
  const submit = form.handleSubmit(async ({ status, ...data }) => {
    await update.mutateAsync({ ...data, isActive: status === "active" });
    onClose();
  });
  return (
    <Dialog open onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
        <DialogHeader className="shrink-0 border-b px-6 py-4 text-left">
          <DialogTitle className="flex items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-surface text-primary">
              <Building2 className="size-5" />
            </span>
            Edit Company
          </DialogTitle>
          <DialogDescription>Perbarui identitas, informasi dasar, dan status company.</DialogDescription>
        </DialogHeader>
        <FormProvider {...form}>
          <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
              <section className="space-y-4 rounded-xl border border-neutral-border p-4">
                <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                  <Building2 className="size-4 text-primary" />
                  Informasi Company
                </h3>
                {/* Logo langsung tersimpan saat dipilih atau dihapus. */}
                <LogoField
                  name={company.name}
                  logoUrl={company.logoUrl}
                  busy={busy}
                  uploading={uploadLogo.isPending}
                  onPick={(file) => uploadLogo.mutate(file)}
                  onRemove={() => removeLogo.mutate(undefined)}
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormInput name="name" label="Nama Company" />
                  <div>
                    <FormSelect name="status" label="Status" options={USER_STATUS_OPTIONS} placeholder="Pilih status" />
                    <p className="mt-1 text-xs text-muted-foreground">Inactive: semua user-nya tidak bisa login dan sesinya langsung berakhir.</p>
                  </div>
                </div>
                <CompanyProfileFields />
              </section>
            </div>
            <DialogFooter className="mx-0 mb-0 shrink-0 border-t px-6 py-4 sm:justify-between">
              <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
                Batal
              </Button>
              <Button type="submit" disabled={busy}>
                <Save className="size-4" />
                {update.isPending ? "Menyimpan..." : "Simpan Perubahan"}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}

export function CreateCompanyDialog({ open, onOpenChange }: DialogProps) {
  const create = useCreateCompany();
  const categories = useBusinessCategories();
  const form = useForm<z.infer<typeof companySchema>>({
    resolver: zodResolver(companySchema),
    defaultValues: { name: "", email: "", phone: "", address: "", businessCategoryId: NO_CATEGORY, adminName: "", adminEmail: "", adminPassword: "" },
  });
  const submit = form.handleSubmit(async ({ businessCategoryId, ...data }) => {
    await create.mutateAsync({ ...data, ...(businessCategoryId !== NO_CATEGORY ? { businessCategoryId } : {}), logo });
    form.reset();
    setLogo(null);
    onOpenChange(false);
  });
  const [logo, setLogo] = useState<File | null>(null);
  const logoPreview = useMemo(() => (logo ? URL.createObjectURL(logo) : null), [logo]);
  useEffect(() => () => {
    if (logoPreview) URL.revokeObjectURL(logoPreview);
  }, [logoPreview]);
  const companyName = useWatch({ control: form.control, name: "name" });
  const categoryId = useWatch({ control: form.control, name: "businessCategoryId" });
  const category = (categories.data ?? []).find((item) => item.id === categoryId);
  return (
    <Dialog open={open} onOpenChange={(next) => !create.isPending && onOpenChange(next)}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
        <DialogHeader className="shrink-0 border-b px-6 py-4 text-left">
          <DialogTitle className="flex items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-surface text-primary">
              <Building2 className="size-5" />
            </span>
            Tambah Company
          </DialogTitle>
          <DialogDescription>Company baru dibuat beserta Admin Perusahaan pertamanya.</DialogDescription>
        </DialogHeader>
        <FormProvider {...form}>
          <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
              <section className="space-y-4 rounded-xl border border-neutral-border p-4">
                <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                  <Building2 className="size-4 text-primary" />
                  Informasi Company
                </h3>
                <LogoField name={companyName} logoUrl={logoPreview} busy={create.isPending} onPick={setLogo} onRemove={() => setLogo(null)} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormInput name="name" label="Nama Company" placeholder="PT Contoh Properti" />
                  <div>
                    <FormSelect
                      name="businessCategoryId"
                      label="Kategori Bisnis"
                      placeholder="Pilih kategori bisnis"
                      isLoading={categories.isLoading}
                      searchable
                      filterOptionsBySearch
                      portalInsideDialog
                      searchPlaceholder="Cari kategori..."
                      options={[
                        { value: NO_CATEGORY, label: "Tanpa kategori (data bawaan)" },
                        ...(categories.data ?? []).map((item) => ({ value: item.id, label: item.name })),
                      ]}
                    />
                  </div>
                </div>
                <p className="flex items-start gap-2 rounded-lg bg-neutral-surface px-3 py-2 text-xs text-ink-tertiary">
                  <Info className="mt-0.5 size-4 shrink-0 text-primary" />
                  {category
                    ? `${category.description ? `${category.description} ` : ""}Pipeline, label, sumber lead, form template, dan konfigurasi lain disalin dari template kategori ini.`
                    : "Tanpa kategori, company memakai konfigurasi bawaan standar."}
                </p>
                <CompanyProfileFields />
              </section>
              <section className="space-y-4 rounded-xl border border-neutral-border p-4">
                <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                  <UserRound className="size-4 text-primary" />
                  Admin Perusahaan
                </h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormInput name="adminName" label="Nama" placeholder="Nama admin" />
                  <FormInput name="adminEmail" label="Email" type="email" placeholder="admin@perusahaan.com" />
                  <FormInput name="adminPassword" label="Password" type="password" placeholder="Minimal 8 karakter" autoComplete="new-password" />
                </div>
              </section>
            </div>
            <DialogFooter className="mx-0 mb-0 shrink-0 border-t px-6 py-4 sm:justify-between">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={create.isPending}>
                Batal
              </Button>
              <Button type="submit" disabled={create.isPending}>
                <Save className="size-4" />
                {create.isPending ? "Menyimpan..." : "Simpan Company"}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}

/** Tanpa companyId (halaman User Management), company dipilih di form. */
export function CreateUserDialog({ companyId, open, onOpenChange }: DialogProps & { companyId?: string }) {
  const companies = useAdminCompanies();
  const form = useForm<z.infer<typeof userSchema>>({
    resolver: zodResolver(userSchema),
    defaultValues: { companyId: companyId ?? "", name: "", email: "", password: "", role: "member", status: "active" },
  });
  const selectedCompanyId = useWatch({ control: form.control, name: "companyId" });
  const create = useCreateCompanyUser(selectedCompanyId);
  const submit = form.handleSubmit(async ({ companyId: _companyId, status, ...data }) => {
    await create.mutateAsync({ ...data, isActive: status === "active" });
    form.reset();
    onOpenChange(false);
  });
  return (
    <Dialog open={open} onOpenChange={(next) => !create.isPending && onOpenChange(next)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Tambah User</DialogTitle>
          <DialogDescription>User baru langsung bisa login dengan email dan password ini.</DialogDescription>
        </DialogHeader>
        <FormProvider {...form}>
          <form onSubmit={submit} className="grid gap-4">
            {!companyId && (
              <FormSelect
                name="companyId"
                label="Company"
                placeholder="Pilih company"
                searchable
                isLoading={companies.isLoading}
                options={(companies.data ?? []).map((company) => ({ value: company.id, label: company.name }))}
              />
            )}
            <FormInput name="name" label="Nama" placeholder="Nama user" />
            <FormInput name="email" label="Email" type="email" placeholder="user@perusahaan.com" />
            <FormInput name="password" label="Password" type="password" placeholder="Minimal 8 karakter" autoComplete="new-password" />
            <FormSelect name="role" label="Role" options={COMPANY_ROLE_OPTIONS} placeholder="Pilih role" />
            <FormSelect name="status" label="Status" options={USER_STATUS_OPTIONS} placeholder="Pilih status" />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={create.isPending}>
                Batal
              </Button>
              <Button type="submit" disabled={create.isPending}>
                {create.isPending ? "Menyimpan..." : "Simpan"}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}

/** Render hanya saat ada user terpilih agar nilai awal selalu sesuai user tersebut. */
export function EditUserDialog({ companyId, user, onClose }: { companyId: string; user: AdminCompanyUser; onClose: () => void }) {
  const update = useUpdateCompanyUser(companyId);
  const form = useForm<z.infer<typeof editSchema>>({
    resolver: zodResolver(editSchema),
    defaultValues: { name: user.name ?? "", role: user.role, status: user.isActive ? "active" : "inactive", password: "" },
  });
  const submit = form.handleSubmit(async (data) => {
    await update.mutateAsync({
      userId: user.id,
      name: data.name,
      role: data.role as CompanyRole,
      isActive: data.status === "active",
      ...(data.password ? { password: data.password } : {}),
    });
    onClose();
  });
  return (
    <Dialog open onOpenChange={(next) => !next && !update.isPending && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit User</DialogTitle>
          <DialogDescription>{user.email}</DialogDescription>
        </DialogHeader>
        <FormProvider {...form}>
          <form onSubmit={submit} className="grid gap-4">
            <FormInput name="name" label="Nama" />
            <FormSelect name="role" label="Role" options={COMPANY_ROLE_OPTIONS} placeholder="Pilih role" />
            <div>
              <FormSelect name="status" label="Status" options={USER_STATUS_OPTIONS} placeholder="Pilih status" />
              <p className="mt-1 text-xs text-muted-foreground">User Inactive tidak bisa login, dan sesinya langsung berakhir.</p>
            </div>
            <FormInput
              name="password"
              label="Password Baru"
              type="password"
              placeholder="Kosongkan jika tidak diganti"
              helperText="Isi untuk mereset password user ini."
              autoComplete="new-password"
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose} disabled={update.isPending}>
                Batal
              </Button>
              <Button type="submit" disabled={update.isPending}>
                {update.isPending ? "Menyimpan..." : "Simpan"}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
