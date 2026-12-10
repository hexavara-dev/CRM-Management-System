"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, FormProvider, useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormInput } from "@/components/ui/form-input";
import FormSelect from "@/components/ui/form-select";
import { FormTextarea } from "@/components/ui/form-textarea";
import {
  COST_PROJECT_STATUS_LABEL,
  type CostProject,
  type CostProjectDetail,
  type CostProjectStatus,
  useCostProjectMutations,
} from "@/hooks/use-cost-projects";

// Sama dengan validasi backend (presentation/validation/costProject.ts).
const schema = z
  .object({
    name: z.string().trim().min(1, "Wajib diisi.").max(150, "Maksimal 150 karakter."),
    location: z.string().trim().max(255, "Maksimal 255 karakter."),
    description: z.string().trim().max(5000, "Maksimal 5000 karakter."),
    budget: z.union([z.literal(""), z.number().min(0, "Tidak boleh negatif.").max(999_999_999_999_999, "Nilai terlalu besar.")]),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pilih tanggal mulai."),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pilih tanggal selesai."),
    status: z.enum(["ONGOING", "FINISH", "CLOSED", "MAINTENANCE", "CANCELED", "HOLD"]),
    isTerminByProgress: z.boolean(),
  })
  .refine((value) => !value.startDate || !value.endDate || value.endDate >= value.startDate, {
    path: ["endDate"],
    message: "Tanggal selesai tidak boleh sebelum tanggal mulai.",
  });

type FormValues = z.infer<typeof schema>;

const STATUS_OPTIONS = Object.entries(COST_PROJECT_STATUS_LABEL).map(([value, label]) => ({ value, label }));

function defaults(project?: CostProject): FormValues {
  return {
    name: project?.name ?? "",
    location: project?.location ?? "",
    description: project?.description ?? "",
    budget: project ? Number(project.budget) : "",
    startDate: project?.startDate.slice(0, 10) ?? "",
    endDate: project?.endDate.slice(0, 10) ?? "",
    status: project?.status ?? "ONGOING",
    isTerminByProgress: project?.isTerminByProgress ?? false,
  };
}

/** Tambah (tanpa project) atau ubah proyek. Render hanya saat dibuka agar nilai awal selalu sesuai. */
export function ProjectDialog({
  project,
  onClose,
  onSaved,
}: {
  project?: CostProject;
  onClose: () => void;
  onSaved?: (project: CostProjectDetail) => void;
}) {
  const { save } = useCostProjectMutations();
  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: defaults(project) });
  const submit = form.handleSubmit(async ({ budget, status, ...values }) => {
    try {
      const saved = await save.mutateAsync({
        ...(project ? { id: project.id, status: status as CostProjectStatus } : {}),
        ...values,
        budget: budget === "" ? 0 : budget,
      });
      onClose();
      onSaved?.(saved);
    } catch {
      // Pesan error ditampilkan oleh mutation; dialog tetap terbuka untuk diperbaiki.
    }
  });

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{project ? "Ubah Proyek" : "Tambah Proyek"}</DialogTitle>
          <DialogDescription>Proyek konstruksi hanya terlihat oleh company Anda.</DialogDescription>
        </DialogHeader>
        <FormProvider {...form}>
          <form onSubmit={submit} className="grid gap-4">
            <FormInput name="name" label="Nama Proyek" placeholder="Pembangunan Gudang A" required />
            <FormInput name="location" label="Lokasi" placeholder="Opsional" />
            <FormInput name="budget" label="Anggaran" currency placeholder="0" />
            <div className="grid gap-4 sm:grid-cols-2">
              <FormInput name="startDate" label="Tanggal Mulai" type="date" required />
              <FormInput name="endDate" label="Tanggal Selesai" type="date" required />
            </div>
            {project && <FormSelect name="status" label="Status" options={STATUS_OPTIONS} placeholder="Pilih status" />}
            <FormTextarea name="description" label="Deskripsi" placeholder="Opsional" rows={3} />
            <Controller
              control={form.control}
              name="isTerminByProgress"
              render={({ field }) => (
                <label className="flex cursor-pointer items-start gap-2 text-sm text-[#1f1f1f]">
                  <Checkbox checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} className="mt-0.5" />
                  <span>
                    Termin berdasarkan progress
                    <span className="block text-xs text-[#6b6b6b]">Penagihan termin mengikuti persentase progress pekerjaan.</span>
                  </span>
                </label>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
                Batal
              </Button>
              <Button type="submit" disabled={save.isPending} className="bg-[#1980C0] text-white hover:bg-[#166ea6]">
                {save.isPending ? "Menyimpan..." : "Simpan"}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
