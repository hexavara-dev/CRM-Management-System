"use client";

import { InfoHint } from "@/app/leads/[id]/components/tabs/activities-tab";
import { LEAD_LABEL_ICONS } from "@/app/crm-configuration/leads-label/label-icons";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Textarea } from "@/components/ui/textarea";
import { useLeadActivityTypeCatalog } from "@/hooks/use-lead-activity-types";
import { CalendarDays, Check, Eye, FileText, Loader2, Paperclip, Plus, Tag, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

export const ACTIVITY_FILE_TYPES = ["image/jpeg", "image/png", "application/pdf"];
export const ACTIVITY_FILE_MAX_BYTES = 10 * 1024 * 1024;

const formatFileSize = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

const formatDate = (value: Date) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(value);

export type ActivityFormValues = {
  /** ID jenis aktivitas dari konfigurasi Leads Activity. */
  typeId: string;
  typeName: string;
  description: string;
  activityDate: Date;
  /** Fase tujuan opsional; kosong = tetap di fase saat ini. */
  stageId?: string;
  files: File[];
};

type ActivityFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subtitle: string;
  /** Mis. "Ubah Fase Leads" / "Ubah Fase Deal". */
  stageLabel: string;
  stageHint: string;
  stageOptions: { value: string; label: string }[];
  currentStageName?: string;
  /** Nilai awal saat dialog dibuka (mis. edit catatan terbaru). */
  initialTypeId?: string;
  initialDescription?: string;
  saving: boolean;
  /** Kembalikan true bila tersimpan agar dialog ditutup. */
  onSubmit: (values: ActivityFormValues) => Promise<boolean>;
};

/** Dialog Tambah Aktivitas yang dipakai detail Lead dan detail Deal. */
export function ActivityFormDialog({ open, onOpenChange, ...props }: ActivityFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[94vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[560px]">
        {/* Konten hanya ter-mount saat terbuka, sehingga form selalu mulai dari nilai awal. */}
        {open && <ActivityForm {...props} onCancel={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function ActivityForm({
  subtitle,
  stageLabel,
  stageHint,
  stageOptions,
  currentStageName,
  initialTypeId,
  initialDescription,
  saving,
  onSubmit,
  onCancel,
}: Omit<ActivityFormDialogProps, "open" | "onOpenChange"> & { onCancel: () => void }) {
  const activityTypes = useLeadActivityTypeCatalog();
  // Kosong = jenis aktif pertama dari konfigurasi.
  const [typeId, setTypeId] = useState(initialTypeId ?? "");
  const selectedTypeId = activityTypes.active.some((type) => type.id === typeId) ? typeId : activityTypes.active[0]?.id ?? "";
  const [description, setDescription] = useState(initialDescription ?? "");
  const [activityDate, setActivityDate] = useState<Date>(() => new Date());
  const [stageId, setStageId] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [preview, setPreview] = useState<{ name: string; type: string; url: string } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const addFiles = (incoming: FileList | null) => {
    if (!incoming) return;
    const accepted: File[] = [];
    for (const file of Array.from(incoming)) {
      if (!ACTIVITY_FILE_TYPES.includes(file.type)) toast.error(`${file.name}: format file tidak didukung.`);
      else if (file.size > ACTIVITY_FILE_MAX_BYTES) toast.error(`${file.name}: ukuran file maksimal 10 MB.`);
      else accepted.push(file);
    }
    if (accepted.length) setFiles((current) => [...current, ...accepted]);
  };

  const openPreview = (file: File) => {
    if (preview) URL.revokeObjectURL(preview.url);
    setPreview({ name: file.name, type: file.type, url: URL.createObjectURL(file) });
  };
  const closePreview = () => {
    if (preview) URL.revokeObjectURL(preview.url);
    setPreview(null);
  };

  const submit = async () => {
    if (!description.trim() || !selectedTypeId) return;
    const saved = await onSubmit({
      typeId: selectedTypeId,
      typeName: activityTypes.byId.get(selectedTypeId)?.name ?? "Aktivitas",
      description: description.trim(),
      activityDate,
      stageId: stageId || undefined,
      files,
    });
    if (saved) onCancel();
  };

  return (
    <>
      <DialogHeader className="shrink-0 border-b px-6 py-3">
        <DialogTitle className="flex items-center gap-2.5 text-base text-[#102A56]">
          <CalendarDays className="size-5 text-[#1769FF]" />
          Tambah Aktivitas
        </DialogTitle>
        <DialogDescription>{subtitle}</DialogDescription>
      </DialogHeader>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
        <section>
          <p className="mb-2 text-xs font-semibold text-[#102A56]">
            Jenis Aktivitas <span className="text-red-500">*</span>
          </p>
          {activityTypes.isLoading ? (
            <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">Memuat jenis aktivitas...</p>
          ) : activityTypes.active.length === 0 ? (
            <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
              Belum ada jenis aktivitas aktif. Tambahkan di CRM Configuration › Leads Activity.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {activityTypes.active.map((type) => {
                const Icon = LEAD_LABEL_ICONS[type.icon] ?? Tag;
                const selected = selectedTypeId === type.id;
                return (
                  <button
                    key={type.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setTypeId(type.id)}
                    className={`relative flex h-[72px] flex-col items-center justify-center gap-1.5 rounded-lg border px-2 text-center text-xs font-medium transition-colors ${
                      selected ? "border-[#1769FF] bg-[#EFF6FF] text-[#1769FF]" : "border-[#D9E2F2] bg-white text-[#344054] hover:bg-[#F8FAFC]"
                    }`}
                  >
                    {selected && (
                      <span className="absolute top-1.5 right-1.5 flex size-4 items-center justify-center rounded-full bg-[#1769FF] text-white">
                        <Check className="size-2.5" strokeWidth={3} />
                      </span>
                    )}
                    <Icon className="size-5" />
                    {type.name}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <div className="grid grid-cols-2 gap-4">
          <section>
            <p className="mb-2 text-xs font-semibold text-[#102A56]">
              Tanggal Aktivitas <span className="text-red-500">*</span>
            </p>
            <Popover>
              <PopoverTrigger asChild>
                <Button type="button" variant="outline" className="h-10 w-full justify-start gap-2 font-normal">
                  <CalendarDays className="size-4 text-[#667085]" />
                  {formatDate(activityDate)}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar mode="single" selected={activityDate} onSelect={(date) => date && setActivityDate(date)} defaultMonth={activityDate} />
              </PopoverContent>
            </Popover>
          </section>

          <section>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#102A56]">
              {stageLabel}
              <span className="font-normal text-[#667085]">(Opsional)</span>
              <InfoHint text={stageHint} />
            </p>
            <SearchableSelect
              value={stageId || undefined}
              onChange={(next) => setStageId(next ?? "")}
              placeholder="Tetap di fase saat ini"
              searchPlaceholder="Cari fase..."
              options={stageOptions}
              triggerClassName="h-10 w-full bg-white text-sm"
            />
            {stageId && (
              <p className="mt-1 text-xs text-[#667085]">
                {`${currentStageName ?? "-"} → ${stageOptions.find((option) => option.value === stageId)?.label ?? ""}`}
              </p>
            )}
          </section>
        </div>

        <section>
          <label htmlFor="activity-detail" className="mb-2 block text-xs font-semibold text-[#102A56]">
            Detail Aktivitas <span className="text-red-500">*</span>
          </label>
          <Textarea
            id="activity-detail"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Tuliskan detail aktivitas..."
            rows={3}
            maxLength={500}
          />
          <p className="mt-1 text-right text-xs text-[#667085]">{description.length} / 500</p>
        </section>

        <section>
          <p className="mb-2 text-xs font-semibold text-[#102A56]">Evidence / Upload</p>
          <input
            ref={fileInput}
            type="file"
            multiple
            accept=".jpg,.jpeg,.png,.pdf"
            className="hidden"
            onChange={(event) => {
              addFiles(event.target.files);
              event.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              addFiles(event.dataTransfer.files);
            }}
            className="flex w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-[#1769FF]/50 bg-[#F5F9FF] px-4 py-4 text-center transition-colors hover:bg-[#EFF6FF]"
          >
            <Upload className="size-6 text-[#1769FF]" />
            <span className="text-xs font-semibold text-[#102A56]">Klik untuk upload atau tarik file ke sini</span>
            <span className="text-xs text-[#667085]">Unggah foto atau dokumen pendukung (JPG, PNG, PDF, maksimal 10 MB)</span>
          </button>

          {files.length > 0 && (
            <ul className="mt-2 space-y-2">
              {files.map((file, index) => (
                <li key={`${file.name}-${index}`} className="flex items-center gap-3 rounded-md border border-[#E4E7EC] px-3 py-2">
                  <span
                    className={`flex size-8 shrink-0 items-center justify-center rounded ${
                      file.type === "application/pdf" ? "bg-[#FEE4E2] text-[#D92D20]" : "bg-[#EFF6FF] text-[#1769FF]"
                    }`}
                  >
                    {file.type === "application/pdf" ? <FileText className="size-4" /> : <Paperclip className="size-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-[#102A56]">{file.name}</p>
                    <p className="text-xs text-[#667085]">{formatFileSize(file.size)}</p>
                  </div>
                  <Button type="button" variant="ghost" size="icon" className="size-7" aria-label={`Lihat ${file.name}`} onClick={() => openPreview(file)}>
                    <Eye className="size-4 text-[#344054]" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    aria-label={`Hapus ${file.name}`}
                    onClick={() => setFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                  >
                    <Trash2 className="size-4 text-[#D92D20]" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <DialogFooter className="mx-0 mb-0 mt-auto shrink-0 border-t px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:justify-between sm:px-6">
        <Button variant="outline" onClick={onCancel}>
          Batal
        </Button>
        <Button disabled={saving || !description.trim() || !selectedTypeId} onClick={submit}>
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
          Simpan Aktivitas
        </Button>
      </DialogFooter>

      <Dialog open={preview !== null} onOpenChange={(next) => !next && closePreview()}>
        <DialogContent className="flex h-[85vh] flex-col gap-0 p-0 sm:max-w-4xl">
          <DialogHeader className="border-b px-6 py-4">
            <DialogTitle className="truncate text-base text-[#102A56]">{preview?.name}</DialogTitle>
            <DialogDescription>Pratinjau evidence aktivitas</DialogDescription>
          </DialogHeader>
          <div className="flex min-h-0 flex-1 items-center justify-center bg-[#F6F8FC] p-4">
            {preview?.type === "application/pdf" ? (
              <iframe title={preview.name} src={preview.url} className="size-full rounded-md bg-white" />
            ) : preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview.url} alt={preview.name} className="max-h-full max-w-full object-contain" />
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
