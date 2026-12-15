"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { FormProvider, useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormInput } from "@/components/ui/form-input";
import FormSelect from "@/components/ui/form-select";
import { FormTextarea } from "@/components/ui/form-textarea";
import {
  COST_CATEGORY_TYPE_LABEL,
  type CostCategory,
  type CostItemDescription,
  type CostMasterKind,
  type CostMasterRow,
  type CostVendor,
  useCostMasterMutations,
} from "@/hooks/use-cost-master";
import { USER_STATUS_OPTIONS } from "@/lib/roles";

// Sama dengan validasi backend (presentation/validation/costMaster.ts).
const required = (max: number) => z.string().trim().min(1, "Wajib diisi.").max(max, `Maksimal ${max} karakter.`);
const optional = (max: number) => z.string().trim().max(max, `Maksimal ${max} karakter.`);
const status = z.enum(["active", "inactive"]);

const SCHEMAS = {
  categories: z.object({ name: required(100), costType: z.enum(["PER_ITEM", "BORONGAN"], { message: "Pilih tipe biaya." }), description: optional(1000), status }),
  vendors: z.object({
    name: required(150),
    contactPerson: optional(150),
    phone: z.union([z.literal(""), z.string().trim().regex(/^[0-9+()\-\s]{6,30}$/, "Hanya angka, spasi, +, -, dan tanda kurung (6-30 karakter).")]),
    email: z.union([z.literal(""), z.string().trim().email("Email tidak valid.").max(255, "Maksimal 255 karakter.")]),
    address: optional(1000),
    status,
  }),
  "item-descriptions": z.object({ description: required(191), status }),
};

const TITLE: Record<CostMasterKind, string> = {
  categories: "Kategori CBS",
  vendors: "Vendor",
  "item-descriptions": "Deskripsi Item Biaya",
};

const COST_TYPE_OPTIONS = Object.entries(COST_CATEGORY_TYPE_LABEL).map(([value, label]) => ({ value, label }));

function defaults(kind: CostMasterKind, row?: CostMasterRow<CostMasterKind>): Record<string, string> {
  const state = row ? (row.isActive ? "active" : "inactive") : "active";
  if (kind === "categories") {
    const r = row as CostCategory | undefined;
    return { name: r?.name ?? "", costType: r?.costType ?? "PER_ITEM", description: r?.description ?? "", status: state };
  }
  if (kind === "vendors") {
    const r = row as CostVendor | undefined;
    return {
      name: r?.name ?? "",
      contactPerson: r?.contactPerson ?? "",
      phone: r?.phone ?? "",
      email: r?.email ?? "",
      address: r?.address ?? "",
      status: state,
    };
  }
  return { description: (row as CostItemDescription | undefined)?.description ?? "", status: state };
}

/** Tambah (tanpa row) atau ubah data master. Render hanya saat dibuka agar nilai awal selalu sesuai. */
export function MasterDialog({ kind, row, onClose }: { kind: CostMasterKind; row?: CostMasterRow<CostMasterKind>; onClose: () => void }) {
  const { save } = useCostMasterMutations(kind);
  const form = useForm<Record<string, string>>({
    // Tiga bentuk form dalam satu komponen; schema dipilih per jenis.
    resolver: zodResolver(SCHEMAS[kind] as never) as never,
    defaultValues: defaults(kind, row),
  });
  const submit = form.handleSubmit(async ({ status: state, ...values }) => {
    try {
      await save.mutateAsync({ ...(row ? { id: row.id } : {}), ...values, isActive: state === "active" });
      onClose();
    } catch {
      // Pesan error (mis. nama sudah dipakai) ditampilkan oleh mutation; dialog tetap terbuka untuk diperbaiki.
    }
  });

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{row ? `Ubah ${TITLE[kind]}` : `Tambah ${TITLE[kind]}`}</DialogTitle>
          <DialogDescription>Data ini hanya berlaku untuk company Anda.</DialogDescription>
        </DialogHeader>
        <FormProvider {...form}>
          <form onSubmit={submit} className="grid gap-4">
            {kind === "categories" && (
              <>
                <FormInput name="name" label="Nama Kategori" placeholder="Material" />
                <FormSelect name="costType" label="Tipe Biaya" options={COST_TYPE_OPTIONS} placeholder="Pilih tipe biaya" />
                <FormTextarea name="description" label="Deskripsi" placeholder="Opsional" rows={3} />
              </>
            )}
            {kind === "vendors" && (
              <>
                <FormInput name="name" label="Nama Vendor" placeholder="PT Baja Perkasa" />
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormInput name="contactPerson" label="Contact Person" placeholder="Opsional" />
                  <FormInput name="phone" label="Telepon" placeholder="0812 3456 7890" />
                </div>
                <FormInput name="email" label="Email" type="email" placeholder="Opsional" />
                <FormTextarea name="address" label="Alamat" placeholder="Opsional" rows={3} />
              </>
            )}
            {kind === "item-descriptions" && <FormInput name="description" label="Deskripsi Item" placeholder="Semen 50 kg" />}
            <FormSelect name="status" label="Status" options={USER_STATUS_OPTIONS} placeholder="Pilih status" />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
                Batal
              </Button>
              <Button type="submit" disabled={save.isPending} className="bg-primary text-white hover:bg-primary-hover">
                {save.isPending ? "Menyimpan..." : "Simpan"}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
