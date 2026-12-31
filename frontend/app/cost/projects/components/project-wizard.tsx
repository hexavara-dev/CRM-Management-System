"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Ban, Check, Plus, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Controller, FormProvider, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Stepper } from "@/app/projects/create/stepper";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { FormFileUpload } from "@/components/ui/form-file-upload";
import { FormInput } from "@/components/ui/form-input";
import FormSelect from "@/components/ui/form-select";
import { FormTextarea } from "@/components/ui/form-textarea";
import { HelperText } from "@/components/ui/helper-text";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCostMasterList } from "@/hooks/use-cost-master";
import {
  COST_BUDGET_TYPE_LABEL,
  COST_PROJECT_STATUS_LABEL,
  type CostProjectDetail,
  type CostProjectTerminDraft,
  useCostProjectWizard,
} from "@/hooks/use-cost-projects";
import { useCostTermins } from "@/hooks/use-cost-termins";
import { useCostWbs } from "@/hooks/use-cost-wbs";
import { formatRupiah } from "@/lib/helper";
import { cn } from "@/lib/utils";
import { projectDuration } from "./project-card";
import { formatProjectDate } from "./project-status";

const STEPS = ["Project", "Termin", "Cost Breakdown Structure (CBS)", "Preview"] as const;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_MONEY = 999_999_999_999_999;
const BUDGET_TYPE_OPTIONS = Object.entries(COST_BUDGET_TYPE_LABEL).map(([value, label]) => ({ value, label }));
const STATUS_OPTIONS = Object.entries(COST_PROJECT_STATUS_LABEL).map(([value, label]) => ({ value, label }));

// Sama dengan validasi backend (presentation/validation/costProject.ts).
const projectSchema = z
  .object({
    name: z.string().trim().min(1, "Wajib diisi.").max(150, "Maksimal 150 karakter."),
    budget: z.union([z.literal(""), z.number().min(1, "Wajib diisi.").max(MAX_MONEY, "Nilai terlalu besar.")]).refine((value) => value !== "", "Wajib diisi."),
    status: z.enum(["ONGOING", "FINISH", "CLOSED", "MAINTENANCE", "CANCELED", "HOLD"], { message: "Pilih status." }),
    location: z.string().trim().min(1, "Wajib diisi.").max(255, "Maksimal 255 karakter."),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pilih tanggal mulai."),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pilih tanggal selesai."),
    description: z.string().trim().max(5000, "Maksimal 5000 karakter."),
    isTerminByProgress: z.boolean(),
    budgetType: z.enum(["RAP", "RAB"], { message: "Pilih jenis anggaran." }),
    marginPercent: z.string().trim(),
    image: z
      .any()
      .refine((files?: FileList) => !files?.[0] || IMAGE_TYPES.includes(files[0].type), "Foto harus JPG, PNG, atau WEBP.")
      .refine((files?: FileList) => !files?.[0] || files[0].size <= MAX_IMAGE_BYTES, "Ukuran foto maksimal 5 MB."),
  })
  .superRefine((value, ctx) => {
    if (value.budgetType !== "RAB") return;
    const margin = Number(value.marginPercent.replace(",", "."));
    if (value.marginPercent === "") ctx.addIssue({ code: "custom", path: ["marginPercent"], message: "Wajib diisi untuk RAB." });
    else if (!Number.isFinite(margin) || margin < 0 || margin >= 100) ctx.addIssue({ code: "custom", path: ["marginPercent"], message: "Target margin harus 0 sampai 99,99%." });
    else if (Math.round(margin * 100) !== margin * 100) ctx.addIssue({ code: "custom", path: ["marginPercent"], message: "Maksimal 2 angka desimal." });
  })
  .refine((value) => !value.startDate || !value.endDate || value.endDate >= value.startDate, {
    path: ["endDate"],
    message: "Tanggal selesai tidak boleh sebelum tanggal mulai.",
  });

type ProjectInput = z.input<typeof projectSchema>;
type ProjectValues = z.output<typeof projectSchema>;

const terminSchema = z.object({
  progressPercent: z.union([z.literal(""), z.coerce.number().min(0, "Minimal 0.").max(100, "Maksimal 100.")]),
  nominal: z.union([z.literal(""), z.number().min(1, "Wajib diisi.").max(MAX_MONEY, "Nilai terlalu besar.")]).refine((value) => value !== "", "Wajib diisi."),
  description: z.string().trim().min(1, "Wajib diisi.").max(255, "Maksimal 255 karakter."),
});

type TerminValues = z.input<typeof terminSchema>;
type TerminOutput = z.output<typeof terminSchema>;

const percentLabel = (value: number | null) => (value === null ? "-" : `${value.toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`);

function Panel({ title, subtitle, aside, children }: { title: string; subtitle?: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-neutral-border">
      <div className="flex items-start justify-between gap-3 border-b border-neutral-border px-5 py-4">
        <div>
          <h3 className="text-base font-semibold text-primary">{title}</h3>
          {subtitle && <p className="text-sm text-primary">{subtitle}</p>}
        </div>
        {aside}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

function projectDefaults(project?: CostProjectDetail): ProjectInput {
  return {
    name: project?.name ?? "",
    budget: project ? Number(project.budget) : "",
    status: project?.status ?? "ONGOING",
    location: project?.location ?? "",
    startDate: project?.startDate.slice(0, 10) ?? "",
    endDate: project?.endDate.slice(0, 10) ?? "",
    description: project?.description ?? "",
    isTerminByProgress: project?.isTerminByProgress ?? false,
    budgetType: project?.budgetType ?? "RAP",
    marginPercent: project?.budgetType === "RAB" ? String(Number(project.marginPercent)) : "",
    image: undefined,
  };
}

/** Wizard tambah/ubah proyek: Project → Termin → CBS → Preview. Render hanya saat dibuka. */
export function ProjectWizard({
  project,
  onClose,
  onSaved,
}: {
  project?: CostProjectDetail;
  onClose: () => void;
  onSaved?: (project: CostProjectDetail) => void;
}) {
  const editing = Boolean(project);
  const save = useCostProjectWizard();
  const [step, setStep] = useState(0);
  // null = belum diubah; pakai termin tersimpan (mode ubah) atau daftar kosong.
  const [editedTermins, setTermins] = useState<CostProjectTerminDraft[] | null>(null);
  const [categoryIds, setCategoryIds] = useState<string[]>(() => project?.categories.map((row) => row.category.id) ?? []);
  const [removeImage, setRemoveImage] = useState(false);

  const form = useForm<ProjectInput, unknown, ProjectValues>({ resolver: zodResolver(projectSchema), defaultValues: projectDefaults(project), mode: "onTouched" });
  const values = useWatch({ control: form.control });
  const terminForm = useForm<TerminValues, unknown, TerminOutput>({ resolver: zodResolver(terminSchema), defaultValues: { progressPercent: "", nominal: "", description: "" } });

  // Mode ubah: termin yang sudah tersimpan jadi isi awal daftar termin.
  const savedTermins = useCostTermins(project?.id);
  const existingTermins = useMemo<CostProjectTerminDraft[]>(
    () =>
      (savedTermins.data?.termins ?? [])
        .filter((row) => row.category === "TERMIN")
        .map((row) => ({
          id: row.id,
          description: row.description,
          nominal: Number(row.nominal),
          progressPercent: row.progressPercent === null ? null : Number(row.progressPercent),
        })),
    [savedTermins.data],
  );
  const termins = editedTermins ?? existingTermins;

  const categories = useCostMasterList("categories", { page: 1, limit: 100, isActive: true });
  // Kategori nonaktif yang sudah terpilih tetap ditampilkan agar bisa dipertahankan atau dilepas.
  const categoryChoices = useMemo(() => {
    const active = (categories.data?.data ?? []).map((category) => ({ id: category.id, name: category.name, description: category.description }));
    const inactive = (project?.categories ?? [])
      .filter(({ category }) => !category.isActive)
      .map(({ category }) => ({ id: category.id, name: `${category.name} (Nonaktif)`, description: null }));
    return [...active, ...inactive];
  }, [categories.data, project]);

  // Jenis anggaran terkunci setelah WBS punya harga (backend juga menolak).
  const wbs = useCostWbs(project?.id);
  const budgetTypeLocked = Boolean(wbs.data?.items.some((row) => row.costs.length > 0));
  const isRab = values.budgetType === "RAB";
  const margin = Number(String(values.marginPercent ?? "").replace(",", ".")) || 0;
  // Dasar pratinjau: total RAB dari WBS bila sudah ada harga, selain itu Budget yang sedang diisi.
  const totalRab = Number(wbs.data?.summary.totalRab ?? 0);
  const marginBase = totalRab > 0 ? totalRab : Number(values.budget) || 0;
  const marginBaseLabel = totalRab > 0 ? "total RAB" : "budget";
  const costLimit = Math.round((marginBase * (100 - margin)) / 100);
  const budget = typeof values.budget === "number" ? values.budget : 0;
  const byProgress = Boolean(values.isTerminByProgress);
  const totalTermin = termins.reduce((sum, termin) => sum + termin.nominal, 0);
  const remaining = budget - totalTermin;
  const imageFile = (values.image as FileList | undefined)?.[0];
  const imagePreview = useMemo(() => (imageFile ? URL.createObjectURL(imageFile) : null), [imageFile]);
  useEffect(
    () => () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    },
    [imagePreview],
  );
  const currentImage = imagePreview ?? (!removeImage ? (project?.imageUrl ?? null) : null);

  const next = async () => {
    if (step === 0 && !(await form.trigger())) return;
    setStep((current) => Math.min(current + 1, STEPS.length - 1));
  };

  const addTermin = terminForm.handleSubmit((termin) => {
    const nominal = Number(termin.nominal);
    if (nominal > remaining) {
      terminForm.setError("nominal", { message: `Melebihi sisa budget (${formatRupiah(Math.max(remaining, 0))}).` });
      return;
    }
    let progressPercent: number | null = null;
    if (byProgress) {
      if (String(termin.progressPercent) === "") {
        terminForm.setError("progressPercent", { message: "Wajib diisi." });
        return;
      }
      progressPercent = Number(termin.progressPercent);
      const last = termins.at(-1)?.progressPercent;
      if (last !== null && last !== undefined && progressPercent <= last) {
        terminForm.setError("progressPercent", { message: `Harus lebih dari ${percentLabel(last)}.` });
        return;
      }
    }
    setTermins([...termins, { description: termin.description.trim(), nominal, progressPercent }]);
    terminForm.reset({ progressPercent: "", nominal: "", description: "" });
  });

  const submit = async () => {
    const valid = await form.trigger();
    if (!valid) {
      setStep(0);
      return;
    }
    const { budget: budgetValue, image, isTerminByProgress, budgetType, marginPercent, ...rest } = projectSchema.parse(form.getValues());
    const file = (image as FileList | undefined)?.[0] ?? null;
    try {
      const saved = await save.mutateAsync({
        id: project?.id,
        existingTermins,
        input: {
          project: {
            ...rest,
            budget: budgetValue,
            isTerminByProgress,
            budgetType,
            marginPercent: budgetType === "RAB" ? Number(marginPercent.replace(",", ".")) : 0,
          },
          // Persentase hanya dikirim untuk proyek berbasis progress.
          termins: termins.map((termin) => ({ ...termin, progressPercent: isTerminByProgress ? termin.progressPercent : null })),
          categoryIds,
          image: file,
          removeImage: removeImage && !file,
        },
      });
      onClose();
      onSaved?.(saved);
    } catch {
      // Pesan error ditampilkan oleh mutation; wizard tetap terbuka untuk diperbaiki.
    }
  };

  const canNext =
    step === 0 ? Boolean(values.name && values.budget !== "" && values.location && values.startDate && values.endDate && (!isRab || values.marginPercent)) : true;
  const selectedCategories = categoryChoices.filter((category) => categoryIds.includes(category.id));

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl">
        <div className="flex flex-col gap-3 border-b border-neutral-border py-5 pr-14 pl-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <DialogTitle className="text-xl font-semibold text-ink">{editing ? "Edit Project" : "Create New Project"}</DialogTitle>
            <DialogDescription className="sr-only">Isi data proyek, termin, dan kategori CBS lalu periksa ringkasannya.</DialogDescription>
          </div>
          <Stepper current={step} steps={STEPS} className="flex-wrap text-sm" />
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <FormProvider {...form}>
            {step === 0 && (
              <Panel title="Project Information" subtitle="Project information details">
                <div className="grid gap-4 md:grid-cols-2">
                  <FormInput name="name" label="Project Name" placeholder="Input Project Name" required />
                  <FormInput name="budget" label="Budget" currency placeholder="Rp 0" required />
                  <FormSelect name="status" label="Status" options={STATUS_OPTIONS} placeholder="Select Status" required portalInsideDialog position="popper" className="data-[size=default]:h-9 rounded-md px-3 shadow-sm" />
                  <FormInput name="startDate" label="Start Date" type="date" required />
                  <FormInput name="location" label="Location" placeholder="Input Location" required />
                  <FormInput name="endDate" label="End Date" type="date" required />
                  <div>
                    <FormSelect
                      name="budgetType"
                      label="Jenis Anggaran"
                      options={BUDGET_TYPE_OPTIONS}
                      placeholder="Pilih Jenis Anggaran"
                      required
                      disabled={budgetTypeLocked}
                      portalInsideDialog
                      position="popper"
                      className="data-[size=default]:h-9 rounded-md px-3 shadow-sm"
                    />
                    <HelperText className="mt-1.5">
                      {budgetTypeLocked
                        ? "Tidak bisa diubah karena WBS sudah memiliki harga."
                        : isRab
                          ? "Total WBS = nilai jual; batas biaya aktual dipotong target margin."
                          : "Total WBS = anggaran biaya pelaksanaan (batas biaya aktual)."}
                    </HelperText>
                    {isRab && totalRab > 0 && <HelperText className="mt-0.5 font-medium text-ink">Total RAB saat ini: {formatRupiah(totalRab)}</HelperText>}
                  </div>
                  {isRab ? (
                    <FormInput
                      name="marginPercent"
                      label="Target Margin (%)"
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={99.99}
                      step="0.01"
                      placeholder="Contoh: 30"
                      required
                      helperText={
                        marginBase > 0
                          ? `Target margin ${formatRupiah(marginBase - costLimit)} · batas biaya aktual ${formatRupiah(costLimit)} (${(100 - margin).toLocaleString("id-ID", { maximumFractionDigits: 2 })}% dari ${marginBaseLabel} ${formatRupiah(marginBase)}).`
                          : `Batas biaya aktual = ${(100 - margin).toLocaleString("id-ID", { maximumFractionDigits: 2 })}% dari total RAB.`
                      }
                    />
                  ) : (
                    <div className="hidden md:block" />
                  )}
                  <div className="md:col-span-2">
                    <FormTextarea name="description" label="Description" placeholder="Deskripsi singkat proyek (opsional)" rows={2} />
                  </div>
                  <div className="md:col-span-2">
                    <FormFileUpload
                      name="image"
                      label="Project Image"
                      accept={IMAGE_TYPES.join(",")}
                      helperText="Opsional. JPG, PNG, atau WEBP maksimal 5 MB. Tanpa foto, header proyek memakai gambar default."
                    />
                    {currentImage && (
                      <div className="mt-3 flex items-center gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={currentImage} alt="Foto proyek" className="h-20 w-32 rounded-lg border border-neutral-border object-cover" />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            form.setValue("image", undefined);
                            if (project?.imageUrl) setRemoveImage(true);
                          }}
                        >
                          <X className="size-4" />
                          Hapus foto
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </Panel>
            )}

            {step === 1 && (
              <>
                <Panel
                  title="Termin Information"
                  subtitle="Project Milestone Schedule Information"
                  aside={
                    <div className="text-right">
                      <p className="text-sm text-primary">Remaining Budget</p>
                      <p className={cn("text-xl font-bold tabular-nums", remaining < 0 ? "text-danger" : "text-success")}>{formatRupiah(remaining)}</p>
                    </div>
                  }
                >
                  <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                    <FormProvider {...terminForm}>
                      <form onSubmit={addTermin} className="space-y-4 rounded-xl border border-neutral-border bg-neutral-surface p-4">
                        <p className="font-semibold text-ink">Add a Termin</p>
                        <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3">
                          <div>
                            <p className="mb-1.5 text-sm font-medium text-ink">Termin</p>
                            <div className="flex h-9 items-center rounded-lg border border-input bg-white px-3 text-sm text-ink-muted">{termins.length + 1}</div>
                          </div>
                          {byProgress ? (
                            <FormInput name="progressPercent" label="Progress (%)" type="number" min={0} max={100} step="0.01" placeholder="0" required />
                          ) : (
                            <div>
                              <p className="mb-1.5 text-sm font-medium text-ink-muted">Progress (%)</p>
                              <div className="flex h-9 items-center rounded-lg border border-input bg-neutral-focus px-3 text-xs text-ink-muted">Centang opsi di bawah</div>
                            </div>
                          )}
                        </div>
                        <FormInput name="nominal" label="Nominal (Rp)" currency placeholder="e.g. 50.000.000" required />
                        <FormInput name="description" label="Description" placeholder="e.g. Down Payment" required />
                        <Button type="submit" variant="outline" className="border-primary bg-primary-surface text-primary hover:bg-primary-surface hover:text-primary">
                          <Plus className="size-4" />
                          Add
                        </Button>
                        <p className="text-xs text-ink-muted italic">*Klik tombol Add untuk memasukkan informasi termin ke dalam daftar</p>
                      </form>
                    </FormProvider>

                    <div className="min-w-0">
                      <p className="mb-2 font-semibold text-ink">Added Termins:</p>
                      {editing && savedTermins.isLoading ? (
                        <Skeleton className="h-40 rounded-xl" />
                      ) : (
                        <div className="overflow-hidden rounded-xl border border-neutral-border">
                          <Table>
                            <TableHeader>
                              <TableRow className="hover:bg-transparent">
                                <TableHead>Termin</TableHead>
                                <TableHead className="text-right">Progress (%)</TableHead>
                                <TableHead className="text-right">Nominal (Rp)</TableHead>
                                <TableHead>Description</TableHead>
                                <TableHead className="w-10" />
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {termins.length === 0 ? (
                                <TableRow className="hover:bg-transparent">
                                  <TableCell colSpan={5} className="py-16 text-center text-ink-subtle">
                                    <span className="inline-flex items-center gap-2">
                                      <Ban className="size-4" />
                                      No termin have been added yet
                                    </span>
                                  </TableCell>
                                </TableRow>
                              ) : (
                                termins.map((termin, index) => (
                                  <TableRow key={termin.id ?? `new-${index}`}>
                                    <TableCell className="font-medium whitespace-nowrap">Termin {index + 1}</TableCell>
                                    <TableCell className="text-right tabular-nums">{byProgress ? percentLabel(termin.progressPercent) : "-"}</TableCell>
                                    <TableCell className="text-right whitespace-nowrap tabular-nums">{formatRupiah(termin.nominal)}</TableCell>
                                    <TableCell className="max-w-[180px] truncate" title={termin.description ?? undefined}>
                                      {termin.description || "-"}
                                    </TableCell>
                                    <TableCell>
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon-sm"
                                        aria-label={`Hapus termin ${index + 1}`}
                                        className="text-danger hover:text-danger"
                                        onClick={() => setTermins(termins.filter((_, rowIndex) => rowIndex !== index))}
                                      >
                                        <Trash2 className="size-4" />
                                      </Button>
                                    </TableCell>
                                  </TableRow>
                                ))
                              )}
                            </TableBody>
                          </Table>
                        </div>
                      )}
                    </div>
                  </div>
                </Panel>

                <Controller
                  control={form.control}
                  name="isTerminByProgress"
                  render={({ field }) => (
                    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-warning-border bg-warning-bg/60 p-4">
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={(checked) => {
                          field.onChange(checked === true);
                          terminForm.clearErrors("progressPercent");
                        }}
                        className="mt-1"
                      />
                      <span>
                        <span className="block font-semibold text-primary-pressed">Are project revenues tied to payment milestones?</span>
                        <span className="block text-sm text-ink-muted">
                          Will the incoming revenue be linked to specific payment milestones (terms)? If so, each project revenue entry will be
                          automatically accumulated toward the current active milestone.
                        </span>
                      </span>
                    </label>
                  )}
                />
              </>
            )}
          </FormProvider>

          {step === 2 && (
            <Panel
              title="Cost Breakdown Structure (CBS)"
              subtitle="The CBS category used for this project's WBS"
              aside={<Badge variant="neutral">{categoryIds.length} Selected Category</Badge>}
            >
              {categories.isLoading ? (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {Array.from({ length: 4 }, (_, index) => (
                    <Skeleton key={index} className="h-16 rounded-lg" />
                  ))}
                </div>
              ) : categoryChoices.length === 0 ? (
                <p className="rounded-lg border border-dashed border-neutral-border py-8 text-center text-sm text-ink-muted">
                  Belum ada kategori CBS aktif. Tambahkan lewat menu Master Data.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {categoryChoices.map((category) => {
                    const selected = categoryIds.includes(category.id);
                    return (
                      <button
                        key={category.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setCategoryIds((ids) => (selected ? ids.filter((id) => id !== category.id) : [...ids, category.id]))}
                        className={cn(
                          "flex cursor-pointer items-start justify-between gap-2 rounded-lg border px-4 py-3 text-left transition-colors",
                          selected ? "border-primary bg-primary-surface" : "border-neutral-border bg-neutral-surface hover:border-primary/40",
                        )}
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-ink">{category.name}</span>
                          <span className="block truncate text-sm text-ink-muted">{category.description || "-"}</span>
                        </span>
                        {selected && <Check className="mt-0.5 size-4 shrink-0 text-primary" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </Panel>
          )}

          {step === 3 && (
            <>
              <Panel title="Project Information">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-lg font-semibold text-ink">{values.name}</p>
                  {values.status && <Badge variant="success">{COST_PROJECT_STATUS_LABEL[values.status]}</Badge>}
                </div>
                <div className="mt-4 grid gap-3 md:grid-cols-3">
                  <div className="rounded-lg border border-success-border bg-success-bg px-4 py-3">
                    <p className="text-sm text-success">Budget</p>
                    <p className="font-semibold text-ink">{formatRupiah(budget)}</p>
                  </div>
                  <div className="rounded-lg border border-neutral-border bg-neutral-surface px-4 py-3">
                    <p className="text-sm text-ink-muted">Jenis Anggaran</p>
                    <p className="font-semibold text-ink">{isRab ? `RAB · Target Margin ${margin.toLocaleString("id-ID", { maximumFractionDigits: 2 })}%` : "RAP"}</p>
                  </div>
                  <div className="rounded-lg border border-neutral-border bg-neutral-surface px-4 py-3">
                    <p className="text-sm text-ink-muted">Date</p>
                    <p className="font-semibold text-ink">
                      {values.startDate && values.endDate
                        ? `${formatProjectDate(values.startDate)} – ${formatProjectDate(values.endDate)} (${projectDuration(values.startDate, values.endDate)})`
                        : "-"}
                    </p>
                  </div>
                  <div className="rounded-lg border border-neutral-border bg-neutral-surface px-4 py-3">
                    <p className="text-sm text-ink-muted">Location</p>
                    <p className="truncate font-semibold text-ink">{values.location || "-"}</p>
                  </div>
                </div>
              </Panel>

              <Panel title="Termin Information" aside={<Badge variant="neutral">{termins.length} Termin</Badge>}>
                {termins.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-neutral-border py-8 text-center text-sm text-ink-muted">Belum ada termin.</p>
                ) : (
                  <div className="overflow-hidden rounded-xl border border-neutral-border">
                    <Table>
                      <TableHeader>
                        <TableRow className="hover:bg-transparent">
                          <TableHead>Termin</TableHead>
                          <TableHead className="text-right">Progres</TableHead>
                          <TableHead className="text-right">Nominal</TableHead>
                          <TableHead>Keterangan</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {termins.map((termin, index) => (
                          <TableRow key={termin.id ?? `preview-${index}`}>
                            <TableCell className="font-medium">Termin {index + 1}</TableCell>
                            <TableCell className="text-right tabular-nums">{byProgress ? percentLabel(termin.progressPercent) : "-"}</TableCell>
                            <TableCell className="text-right font-semibold whitespace-nowrap tabular-nums">{formatRupiah(termin.nominal)}</TableCell>
                            <TableCell className="text-ink-muted">{termin.description || "-"}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                      <TableFooter>
                        <TableRow className="hover:bg-transparent">
                          <TableCell colSpan={2} className="font-semibold">
                            Total termin
                          </TableCell>
                          <TableCell className="text-right font-semibold whitespace-nowrap tabular-nums">{formatRupiah(totalTermin)}</TableCell>
                          <TableCell />
                        </TableRow>
                      </TableFooter>
                    </Table>
                  </div>
                )}
              </Panel>

              <Panel
                title="Cost Breakdown Structure (CBS)"
                subtitle="The CBS category used for this project's WBS"
                aside={<Badge variant="neutral">{selectedCategories.length} Selected Category</Badge>}
              >
                {selectedCategories.length === 0 ? (
                  <p className="text-sm text-ink-muted">Belum ada kategori yang dipilih.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {selectedCategories.map((category) => (
                      <Badge key={category.id} variant="success" className="h-auto px-3 py-1 text-sm">
                        {category.name}
                      </Badge>
                    ))}
                  </div>
                )}
              </Panel>
            </>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4 border-t border-neutral-border px-6 py-4">
          <Button
            type="button"
            variant="outline"
            className="h-11 border-primary text-primary hover:text-primary"
            disabled={save.isPending}
            onClick={() => (step === 0 ? onClose() : setStep(step - 1))}
          >
            {step === 0 ? "Cancel" : "Back"}
          </Button>
          {step < STEPS.length - 1 ? (
            <Button type="button" className="h-11" disabled={!canNext} onClick={next}>
              Next
            </Button>
          ) : (
            <Button type="button" className="h-11" disabled={save.isPending} onClick={submit}>
              {save.isPending ? "Menyimpan..." : editing ? "Save Change" : "Create Project"}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
