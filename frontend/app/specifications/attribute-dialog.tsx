"use client";

import { useEffect } from "react";
import { Controller, FormProvider, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Toggle } from "@/app/crm-configuration/leads-label/toggle";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormInput } from "@/components/ui/form-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useSaveAttributeDefinition,
  type AttributeDefinition,
} from "@/hooks/use-attribute-definitions";

const schema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Nama spesifikasi wajib diisi")
    .max(150, "Nama maksimal 150 karakter"),
  unit: z.string().trim().max(30, "Satuan maksimal 30 karakter"),
  dataType: z.enum(["NUMBER", "STRING"]),
  isActive: z.boolean().optional(),
});
type FormData = z.infer<typeof schema>;

export function AttributeDialog({
  open,
  attribute,
  onOpenChange,
}: {
  open: boolean;
  attribute?: AttributeDefinition;
  onOpenChange: (open: boolean) => void;
}) {
  const save = useSaveAttributeDefinition();
  const form = useForm<FormData>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (!open) return;
    form.reset({
      name: attribute?.name ?? "",
      unit: attribute?.unit ?? "",
      dataType: attribute?.dataType ?? "NUMBER",
      isActive: attribute?.isActive,
    });
  }, [attribute, form, open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
        <DialogHeader className="shrink-0 border-b px-4 py-4 pr-12 sm:px-6">
          <DialogTitle>
            {attribute ? "Edit Spesifikasi" : "Tambah Spesifikasi"}
          </DialogTitle>
          <DialogDescription>
            Spesifikasi aktif tersedia pada tipe unit. Nilai spesifiknya diisi
            saat membuat atau mengubah tipe unit.
          </DialogDescription>
        </DialogHeader>
        <FormProvider {...form}>
          <form
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={form.handleSubmit(async (data) => {
              try {
                await save.mutateAsync({
                  id: attribute?.id,
                  data,
                });
                onOpenChange(false);
              } catch {
                // Mutation menampilkan pesan aman kepada pengguna.
              }
            })}
          >
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-6">
              <FormInput
                name="name"
                label="Nama spesifikasi"
                labelClassname="mb-2 block"
                placeholder="Contoh: Luas Bangunan"
              />
              <FormInput
                name="unit"
                label="Satuan (opsional)"
                labelClassname="mb-2 block"
                placeholder="Contoh: m2, hari, kg"
              />
              <Controller
                control={form.control}
                name="dataType"
                render={({ field }) => (
                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-[#1f1f1f]">
                      Tipe nilai
                    </label>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger aria-label="Tipe nilai">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NUMBER">Angka</SelectItem>
                        <SelectItem value="STRING">Teks</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-[#667085]">
                      {field.value === "NUMBER"
                        ? "Pilih untuk spesifikasi yang memiliki jumlah atau ukuran, misalnya luas bangunan, jumlah kamar, atau durasi."
                        : "Pilih untuk spesifikasi yang cukup ditandai ada atau tidaknya, misalnya garasi, kolam renang, atau balkon."}
                    </p>
                  </div>
                )}
              />
              {attribute && (
                <div className="rounded-lg border border-[#E4E4E7] p-3">
                  <Controller
                    control={form.control}
                    name="isActive"
                    render={({ field }) => (
                      <Toggle
                        label="Aktif"
                        description="Spesifikasi nonaktif tetap tersimpan pada tipe lama, tetapi tidak dipakai untuk konfigurasi baru."
                        checked={field.value ?? false}
                        onChange={field.onChange}
                      />
                    )}
                  />
                </div>
              )}
            </div>
            <DialogFooter className="mx-0 mb-0 shrink-0 rounded-b-xl border-x-0 border-b-0 border-t px-4 py-4 sm:px-6">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={save.isPending}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={save.isPending}
                className="bg-[#1980C0] text-white hover:bg-[#166ea6]"
              >
                {save.isPending ? "Menyimpan..." : "Simpan"}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
