"use client";

import { useEffect } from "react";
import { Controller, FormProvider, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormInput } from "@/components/ui/form-input";
import { LabelText } from "@/components/ui/label-text";
import { ACTIVITY_COLORS, type ActivityColor } from "@/hooks/use-lead-activity-types";
import { type LeadArchiveCategory, useSaveLeadArchiveCategory } from "@/hooks/use-lead-archive-categories";
import { cn } from "@/lib/utils";
import { Toggle } from "../leads-label/toggle";

const COLOR_KEYS = Object.keys(ACTIVITY_COLORS) as [ActivityColor, ...ActivityColor[]];

const schema = z.object({
  name: z.string().trim().min(1, "Nama kategori wajib diisi").max(100, "Nama maksimal 100 karakter"),
  color: z.enum(COLOR_KEYS),
  isActive: z.boolean(),
});
type FormData = z.infer<typeof schema>;

export function ArchiveCategoryDialog({
  open,
  category,
  onOpenChange,
}: {
  open: boolean;
  /** Kategori yang diedit; kosong untuk kategori baru. */
  category?: LeadArchiveCategory;
  onOpenChange: (open: boolean) => void;
}) {
  const save = useSaveLeadArchiveCategory();
  const form = useForm<FormData>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (!open) return;
    form.reset({
      name: category?.name ?? "",
      color: (category?.color as ActivityColor) ?? "blue",
      isActive: category?.isActive ?? true,
    });
  }, [open, category, form]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] gap-5 overflow-y-auto p-4 sm:max-w-lg sm:p-6">
        <DialogHeader>
          <DialogTitle>{category ? "Edit Kategori Arsip" : "Tambah Kategori Arsip"}</DialogTitle>
          <DialogDescription>Kategori yang dipilih saat Lead diarsipkan.</DialogDescription>
        </DialogHeader>
        <FormProvider {...form}>
          <form
            className="space-y-5"
            onSubmit={form.handleSubmit(async (data) => {
              try {
                await save.mutateAsync({
                  id: category?.id,
                  data,
                });
                onOpenChange(false);
              } catch {
                // Pesan error ditampilkan oleh mutation.
              }
            })}
          >
            <FormInput name="name" label="Nama kategori" labelClassname="mb-2 block" placeholder="Contoh: Double Data" />

            <div>
              <LabelText className="mb-2 block">Warna</LabelText>
              <Controller
                control={form.control}
                name="color"
                render={({ field }) => (
                  <div role="radiogroup" aria-label="Pilih warna" className="flex flex-wrap gap-2">
                    {COLOR_KEYS.map((key) => {
                      const preset = ACTIVITY_COLORS[key];
                      const active = field.value === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => field.onChange(key)}
                          className={cn(
                            "rounded-md border px-3 py-1 text-sm font-medium transition-shadow",
                            active ? "ring-2 ring-offset-1" : "border-transparent",
                          )}
                          style={{
                            backgroundColor: preset.bg,
                            color: preset.text,
                            borderColor: active ? preset.text : undefined,
                            ["--tw-ring-color" as string]: preset.text,
                          }}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              />
            </div>

            <div className="rounded-lg border border-[#E4E4E7] p-3">
              <Controller
                control={form.control}
                name="isActive"
                render={({ field }) => (
                  <Toggle
                    label="Aktif"
                    description="Kategori nonaktif tidak bisa dipilih saat mengarsipkan Lead, tetapi arsip lama tetap memakainya."
                    checked={field.value}
                    onChange={field.onChange}
                  />
                )}
              />
            </div>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={save.isPending}>
                Batal
              </Button>
              <Button type="submit" disabled={save.isPending} className="bg-[#1980C0] text-white hover:bg-[#166ea6]">
                {save.isPending ? "Menyimpan..." : "Simpan"}
              </Button>
            </div>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
