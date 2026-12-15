"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormInput } from "@/components/ui/form-input";
import FormSelect from "@/components/ui/form-select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TEAM_ROLE_OPTIONS } from "@/lib/roles";
import {
  type EditUserFormData,
  editUserSchema,
  type ResetPasswordFormData,
  resetPasswordSchema,
} from "@/schemas/user.schema";
import type { User } from "@/types/user";

type UpdateUser = (data: { userId: string; name?: string; role?: string; password?: string }) => Promise<unknown>;

const TEAM_ROLES = ["member", "project_manager", "mandor"] as const;
const teamRole = (role?: string): EditUserFormData["role"] =>
  (TEAM_ROLES as readonly string[]).includes(role ?? "") ? (role as EditUserFormData["role"]) : "member";

/** Ubah nama & role anggota. Email adalah identitas login sehingga hanya ditampilkan. */
export function EditMemberDialog({
  member,
  saving,
  onClose,
  onSave,
}: {
  member: User | null;
  saving: boolean;
  onClose: () => void;
  onSave: UpdateUser;
}) {
  const form = useForm<EditUserFormData>({
    resolver: zodResolver(editUserSchema),
    defaultValues: { name: "", role: "member" },
  });

  useEffect(() => {
    if (member) form.reset({ name: member.name ?? "", role: teamRole(member.role) });
  }, [member, form]);

  const submit = async (values: EditUserFormData) => {
    if (!member) return;
    try {
      await onSave({ userId: member.id, name: values.name, role: values.role });
      onClose();
    } catch {
      // Toast ditangani mutation; dialog tetap terbuka.
    }
  };

  return (
    <Dialog open={!!member} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit Anggota</DialogTitle>
          <DialogDescription>Ubah nama dan role anggota tim.</DialogDescription>
        </DialogHeader>
        <FormProvider {...form}>
          <form onSubmit={form.handleSubmit(submit)} className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="member-email">Email</Label>
              <Input id="member-email" value={member?.email ?? ""} disabled readOnly />
            </div>
            <FormInput name="name" label="Name" placeholder="Nama anggota" />
            <FormSelect name="role" label="Role" options={TEAM_ROLE_OPTIONS} placeholder="Pilih role" />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                Batal
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Menyimpan..." : "Simpan"}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}

/** Owner mengatur ulang password anggota tanpa password lama. */
export function ResetPasswordDialog({
  member,
  saving,
  onClose,
  onSave,
}: {
  member: User | null;
  saving: boolean;
  onClose: () => void;
  onSave: UpdateUser;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const form = useForm<ResetPasswordFormData>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  useEffect(() => {
    if (member) {
      form.reset({ password: "", confirmPassword: "" });
      setShowPassword(false);
    }
  }, [member, form]);

  const submit = async (values: ResetPasswordFormData) => {
    if (!member) return;
    try {
      await onSave({ userId: member.id, password: values.password });
      onClose();
    } catch {
      // Toast ditangani mutation; dialog tetap terbuka.
    }
  };

  const type = showPassword ? "text" : "password";
  return (
    <Dialog open={!!member} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Atur Ulang Password</DialogTitle>
          <DialogDescription>
            Password baru untuk {member?.name || member?.email}. Sampaikan password ini ke anggota secara langsung.
          </DialogDescription>
        </DialogHeader>
        <FormProvider {...form}>
          <form onSubmit={form.handleSubmit(submit)} className="grid gap-4">
            <FormInput name="password" label="Password Baru" type={type} placeholder="Minimal 8 karakter" autoComplete="new-password" />
            <FormInput name="confirmPassword" label="Konfirmasi Password" type={type} placeholder="Ulangi password baru" autoComplete="new-password" />
            <div className="flex items-center gap-2">
              <Checkbox id="show-new-password" checked={showPassword} onCheckedChange={(checked) => setShowPassword(checked === true)} />
              <Label htmlFor="show-new-password" className="cursor-pointer font-normal">
                Tampilkan password
              </Label>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                Batal
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Menyimpan..." : "Atur Ulang"}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
