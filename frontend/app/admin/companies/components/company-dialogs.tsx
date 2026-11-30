"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormInput } from "@/components/ui/form-input";
import FormSelect from "@/components/ui/form-select";
import {
  type AdminCompanyUser,
  useAdminCompanies,
  useCreateCompany,
  useCreateCompanyUser,
  useUpdateCompanyUser,
} from "@/hooks/use-super-admin";
import { COMPANY_ROLE_OPTIONS, type CompanyRole, USER_STATUS_OPTIONS } from "@/lib/roles";

// Sama dengan aturan backend: nama maks 150, email valid, password 8-128 karakter.
const name = z.string().trim().min(1, "Wajib diisi.").max(150, "Maksimal 150 karakter.");
const email = z.string().trim().email("Email tidak valid.").max(255, "Maksimal 255 karakter.");
const password = z.string().min(8, "Minimal 8 karakter.").max(128, "Maksimal 128 karakter.");
const role = z.enum(["owner", "member"], { message: "Pilih role." });

const companySchema = z.object({ name, adminName: name, adminEmail: email, adminPassword: password });
const userSchema = z.object({
  companyId: z.string().min(1, "Pilih company."),
  name,
  email,
  password,
  role,
  status: z.enum(["active", "inactive"]),
});
const editSchema = z.object({ name, role, status: z.enum(["active", "inactive"]), password: z.union([z.literal(""), password]) });

type DialogProps = { open: boolean; onOpenChange: (open: boolean) => void };

export function CreateCompanyDialog({ open, onOpenChange }: DialogProps) {
  const create = useCreateCompany();
  const form = useForm<z.infer<typeof companySchema>>({
    resolver: zodResolver(companySchema),
    defaultValues: { name: "", adminName: "", adminEmail: "", adminPassword: "" },
  });
  const submit = form.handleSubmit(async (data) => {
    await create.mutateAsync(data);
    form.reset();
    onOpenChange(false);
  });
  return (
    <Dialog open={open} onOpenChange={(next) => !create.isPending && onOpenChange(next)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Tambah Company</DialogTitle>
          <DialogDescription>
            Company baru dibuat beserta Admin Perusahaan pertamanya. Data bawaan (status, aktivitas, fasilitas, bank) ikut dibuat.
          </DialogDescription>
        </DialogHeader>
        <FormProvider {...form}>
          <form onSubmit={submit} className="grid gap-4">
            <FormInput name="name" label="Nama Company" placeholder="PT Contoh Properti" />
            <p className="-mb-2 text-sm font-semibold text-[#1f1f1f]">Admin Perusahaan</p>
            <FormInput name="adminName" label="Nama" placeholder="Nama admin" />
            <FormInput name="adminEmail" label="Email" type="email" placeholder="admin@perusahaan.com" />
            <FormInput name="adminPassword" label="Password" type="password" placeholder="Minimal 8 karakter" autoComplete="new-password" />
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
