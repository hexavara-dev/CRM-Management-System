"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ImagePlus, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ErrorText } from "@/components/ui/error-text";
import { FormInput } from "@/components/ui/form-input";
import FormSelect from "@/components/ui/form-select";
import { FormTextarea } from "@/components/ui/form-textarea";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { type CostProgressOverview, useCostProgressMutations } from "@/hooks/use-cost-progress";
import { todayInJakarta } from "../../cost-in/components/cost-in-dialog";

const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_PHOTOS = 5;
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const formatVolume = (value: string | number) => Number(value).toLocaleString("id-ID", { maximumFractionDigits: 3 });

type Item = CostProgressOverview["items"][number];
/** Cara mengisi progres; yang disimpan tetap volume. */
type Mode = "volume" | "percent";

/** Persen dari volume pekerjaan → volume (maks. 3 desimal). */
const percentToVolume = (percent: number, item: Item) => Math.round(((percent * Number(item.volume)) / 100) * 1000) / 1000;
/** Sisa pekerjaan dalam persen (2 desimal, dibulatkan ke bawah agar tidak melebihi sisa volume). */
const remainingPercent = (item: Item) => (Number(item.volume) > 0 ? Math.floor((Number(item.remaining) / Number(item.volume)) * 10000) / 100 : 0);

// Sama dengan validasi backend (presentation/validation/costProgress.ts); sisa volume diperiksa per pekerjaan.
const schemaFor = (items: Item[], startDate: string, mode: Mode) =>
  z
    .object({
      wbsItemId: z.string().min(1, "Pilih pekerjaan."),
      reportDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Pilih tanggal laporan.")
        .refine((value) => value <= todayInJakarta(), "Tanggal tidak boleh di masa depan.")
        .refine((value) => value >= startDate, "Tidak boleh sebelum tanggal mulai proyek."),
      volume: z
        .string()
        .trim()
        .refine(
          (value) => (mode === "percent" ? /^\d+(\.\d{1,2})?$/ : /^\d+(\.\d{1,3})?$/).test(value) && Number(value) > 0,
          mode === "percent" ? "Lebih dari 0, maksimal 2 angka di belakang koma." : "Lebih dari 0, maksimal 3 angka di belakang koma.",
        ),
      description: z.string().trim().min(1, "Keterangan wajib diisi.").max(500, "Maksimal 500 karakter."),
    })
    .superRefine((value, ctx) => {
      const item = items.find((row) => row.id === value.wbsItemId);
      if (!item) return;
      if (mode === "percent") {
        if (Number(value.volume) > remainingPercent(item)) ctx.addIssue({ code: "custom", path: ["volume"], message: `Melebihi sisa ${formatVolume(remainingPercent(item))}%` });
        else if (percentToVolume(Number(value.volume), item) <= 0) ctx.addIssue({ code: "custom", path: ["volume"], message: "Terlalu kecil untuk volume pekerjaan ini." });
      } else if (Number(value.volume) > Number(item.remaining)) {
        ctx.addIssue({ code: "custom", path: ["volume"], message: `Melebihi sisa volume ${formatVolume(item.remaining)} ${item.unit ?? ""}`.trim() });
      }
    });
type FormValues = z.infer<ReturnType<typeof schemaFor>>;

/** Catat progres lapangan: pekerjaan, tanggal, volume yang diselesaikan, keterangan, dan 1–5 foto. */
export function ProgressDialog({ projectId, data, onClose }: { projectId: string; data: CostProgressOverview; onClose: () => void }) {
  const { create } = useCostProgressMutations(projectId);
  const open = data.items.filter((item) => Number(item.volume) > 0 && Number(item.remaining) > 0);
  const [mode, setMode] = useState<Mode>("volume");
  const form = useForm<FormValues>({
    resolver: zodResolver(schemaFor(data.items, data.project.startDate, mode)),
    defaultValues: { wbsItemId: "", reportDate: todayInJakarta(), volume: "", description: "" },
  });
  const wbsItemId = useWatch({ control: form.control, name: "wbsItemId" });
  const selected = data.items.find((item) => item.id === wbsItemId);
  const [photos, setPhotos] = useState<File[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const previews = useMemo(() => photos.map((photo) => URL.createObjectURL(photo)), [photos]);
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);

  const checkPhotos = (list: File[]) => {
    if (list.length === 0) return "Unggah minimal 1 foto.";
    if (list.length > MAX_PHOTOS) return `Maksimal ${MAX_PHOTOS} foto.`;
    if (list.some((photo) => !PHOTO_TYPES.includes(photo.type))) return "Foto harus JPG, PNG, atau WEBP.";
    if (list.some((photo) => photo.size > MAX_PHOTO_BYTES)) return "Ukuran setiap foto maksimal 10 MB.";
    return null;
  };
  const addPhotos = (files: FileList | null) => {
    const next = [...photos, ...Array.from(files ?? [])].slice(0, MAX_PHOTOS + 1);
    setPhotos(next.slice(0, MAX_PHOTOS));
    setPhotoError(next.length > MAX_PHOTOS ? `Maksimal ${MAX_PHOTOS} foto; foto berikutnya diabaikan.` : checkPhotos(next));
  };

  const submit = form.handleSubmit(
    async (values) => {
      const problem = checkPhotos(photos);
      setPhotoError(problem);
      if (problem) return;
      try {
        const item = data.items.find((row) => row.id === values.wbsItemId);
        // Mode persen: dikonversi ke volume; sisa penuh dikirim tepat sisa volumenya agar tidak meleset karena pembulatan.
        const volume =
          mode === "percent" && item
            ? Number(values.volume) >= remainingPercent(item)
              ? item.remaining
              : String(percentToVolume(Number(values.volume), item))
            : values.volume.trim();
        await create.mutateAsync({ ...values, volume, photos });
        onClose();
      } catch {
        // Pesan error ditampilkan oleh mutation; dialog tetap terbuka untuk diperbaiki.
      }
    },
    () => setPhotoError(checkPhotos(photos)),
  );

  return (
    <Dialog open onOpenChange={(value) => !value && !create.isPending && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Catat Progress</DialogTitle>
          <DialogDescription>Isi progres yang diselesaikan sejak laporan terakhir (volume atau persentase), bukan total.</DialogDescription>
        </DialogHeader>
        {open.length === 0 ? (
          <div className="rounded-xl border border-dashed border-neutral-border py-10 text-center text-sm text-ink-muted">
            Tidak ada pekerjaan yang bisa dilaporkan. Semua pekerjaan sudah selesai atau volumenya masih 0.
          </div>
        ) : (
          <FormProvider {...form}>
            <form onSubmit={submit} className="grid gap-4">
              <FormSelect
                name="wbsItemId"
                label="Pekerjaan WBS"
                required
                searchable
                filterOptionsBySearch
                portalInsideDialog
                placeholder="Pilih pekerjaan"
                options={open.map((item) => ({ value: item.id, label: `${item.code} ${item.description}` }))}
              />
              <div className="space-y-2">
                <Label>Isi progres dalam</Label>
                <Tabs
                  value={mode}
                  onValueChange={(value) => {
                    setMode(value as Mode);
                    form.setValue("volume", "");
                    form.clearErrors("volume");
                  }}
                >
                  <TabsList aria-label="Satuan progres" className="h-10">
                    <TabsTrigger value="volume">Volume</TabsTrigger>
                    <TabsTrigger value="percent">Persentase</TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormInput name="reportDate" label="Tanggal Laporan" type="date" min={data.project.startDate} max={todayInJakarta()} required />
                <FormInput
                  name="volume"
                  label={mode === "percent" ? "Progres Dikerjakan (%)" : `Volume Dikerjakan${selected?.unit ? ` (${selected.unit})` : ""}`}
                  inputMode="decimal"
                  placeholder="0"
                  required
                  helperText={
                    !selected
                      ? undefined
                      : mode === "percent"
                        ? `Sisa ${formatVolume(remainingPercent(selected))}% (${formatVolume(selected.remaining)} dari ${formatVolume(selected.volume)} ${selected.unit ?? ""})`.trim()
                        : `Sisa ${formatVolume(selected.remaining)} dari ${formatVolume(selected.volume)} ${selected.unit ?? ""}`.trim()
                  }
                />
              </div>
              <FormTextarea name="description" label="Keterangan" placeholder="Galian sisi utara selesai" maxLength={500} required />
              <div className="space-y-2">
                <Label htmlFor="progressPhotos">
                  Foto Lapangan<span className="text-danger">*</span>
                </Label>
                <div className="flex flex-wrap gap-2">
                  {previews.map((url, index) => (
                    <div key={url} className="relative size-20 overflow-hidden rounded-lg border border-neutral-border">
                      {/* eslint-disable-next-line @next/next/no-img-element -- pratinjau file lokal (blob URL) */}
                      <img src={url} alt={photos[index]?.name ?? `Foto ${index + 1}`} className="size-full object-cover" />
                      <button
                        type="button"
                        aria-label={`Hapus foto ${index + 1}`}
                        className="absolute top-1 right-1 cursor-pointer rounded-full bg-black/60 p-0.5 text-white"
                        onClick={() => {
                          const next = photos.filter((_, position) => position !== index);
                          setPhotos(next);
                          setPhotoError(next.length ? checkPhotos(next) : null);
                        }}
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  ))}
                  {photos.length < MAX_PHOTOS && (
                    <label
                      htmlFor="progressPhotos"
                      className="flex size-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-[#D0D5DD] text-xs text-ink-tertiary hover:bg-neutral-surface"
                    >
                      <ImagePlus className="size-5" />
                      Tambah
                    </label>
                  )}
                </div>
                <input
                  id="progressPhotos"
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(event) => {
                    addPhotos(event.target.files);
                    event.target.value = "";
                  }}
                />
                {photoError ? <ErrorText>{photoError}</ErrorText> : <p className="text-xs text-ink-tertiary">1–5 foto JPG, PNG, atau WEBP, maksimal 10 MB per foto.</p>}
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose} disabled={create.isPending}>
                  Batal
                </Button>
                <Button type="submit" disabled={create.isPending} className="bg-primary text-white hover:bg-primary-hover">
                  {create.isPending ? "Menyimpan..." : "Simpan"}
                </Button>
              </DialogFooter>
            </form>
          </FormProvider>
        )}
      </DialogContent>
    </Dialog>
  );
}
