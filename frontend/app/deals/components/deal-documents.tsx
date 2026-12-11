"use client";

import { CircleCheck, CircleMinus, CircleX, Eye, FileText, Info, Trash2, Upload } from "lucide-react";
import { useRef } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { EvidenceFileType, StageEvidence } from "@/hooks/use-pipeline-stages";
import { cn } from "@/lib/utils";

const MAX_BYTES = 10 * 1024 * 1024;
/** Sama dengan EXTRA_DOCUMENT di backend. */
const EXTRA_DOCUMENT = "Dokumen Tambahan";

const MIME: Record<EvidenceFileType, string[]> = {
  PDF: ["application/pdf"],
  DOC: ["application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  IMAGE: ["image/jpeg", "image/png", "image/webp"],
  SHEET: ["application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
};

export type DealDocument = Pick<StageEvidence, "name" | "fileTypes" | "isRequired" | "description">;

/** Dokumen tahapan pertama untuk jenis pembayaran terpilih, ditambah baris bawaan. */
export function dealDocuments(evidences: StageEvidence[], paymentMethod: string): DealDocument[] {
  const rows: DealDocument[] = evidences.filter(
    ({ paymentMethods }) => !paymentMethods || (paymentMethods as string[]).includes(paymentMethod),
  );
  if (rows.some((row) => row.name === EXTRA_DOCUMENT)) return rows;
  return [
    ...rows,
    {
      name: EXTRA_DOCUMENT,
      fileTypes: ["PDF", "DOC", "IMAGE", "SHEET"],
      isRequired: false,
      description: "Dokumen pendukung lainnya (jika ada).",
    },
  ];
}

const sizeLabel = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(bytes / 1024 / 1024)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

function preview(file: File) {
  const url = URL.createObjectURL(file);
  window.open(url, "_blank", "noopener");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function UploadButton({ document, onSelect }: { document: DealDocument; onSelect: (file: File) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const accepted = document.fileTypes.flatMap((type) => MIME[type]);
  return (
    <>
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        aria-label={`Berkas ${document.name}`}
        accept={accepted.join(",")}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          if (!accepted.includes(file.type)) toast.error(`Tipe berkas ${document.name} tidak sesuai.`);
          else if (file.size > MAX_BYTES) toast.error("Ukuran berkas maksimal 10 MB.");
          else onSelect(file);
        }}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="border-primary text-primary hover:text-primary"
        onClick={() => inputRef.current?.click()}
      >
        <Upload className="size-4" />
        Upload Dokumen
      </Button>
    </>
  );
}

export function DealDocumentsTable({
  documents,
  files,
  showMissing,
  stageName,
  paymentLabel,
  entityLabel = "Deal",
  fulfilledNames = new Set<string>(),
  onChange,
}: {
  documents: DealDocument[];
  files: Record<string, File>;
  /** Tandai dokumen wajib yang belum ada (setelah mencoba simpan). */
  showMissing: boolean;
  stageName?: string;
  paymentLabel?: string;
  /** Menentukan konteks copy dialog tanpa mengubah daftar evidence. */
  entityLabel?: "Lead" | "Deal";
  /** Evidence yang pernah disimpan untuk Deal dan fase ini tidak perlu diunggah ulang. */
  fulfilledNames?: ReadonlySet<string>;
  onChange: (name: string, file: File | undefined) => void;
}) {
  return (
    <>
      <div className="overflow-x-auto rounded-lg border border-neutral-border">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="bg-neutral-surface text-left">
            <tr>
              <th className="w-12 px-3 py-2.5 font-medium">No</th>
              <th className="px-3 py-2.5 font-medium" colSpan={2}>Nama Dokumen</th>
              <th className="px-3 py-2.5 font-medium">Keterangan</th>
              <th className="w-40 px-3 py-2.5 font-medium">Status</th>
              <th className="w-72 px-3 py-2.5 font-medium">File</th>
            </tr>
          </thead>
          <tbody>
            {documents.map((document, index) => {
              const file = files[document.name];
              const fulfilled = fulfilledNames.has(document.name);
              const missing = !file && !fulfilled && document.isRequired;
              return (
                <tr key={document.name} className={cn("border-t border-neutral-border", missing && showMissing && "bg-danger-bg")}>
                  <td className="px-3 py-2.5">{index + 1}</td>
                  <td className="px-3 py-2.5 font-semibold text-ink">{document.name}</td>
                  <td className="w-24 px-3 py-2.5 text-right">
                    <span
                      className={cn(
                        "rounded-md px-2 py-0.5 text-xs font-medium",
                        document.isRequired ? "bg-danger-bg text-danger" : "bg-neutral-focus text-ink-secondary",
                      )}
                    >
                      {document.isRequired ? "Wajib" : "Opsional"}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-ink-secondary">{document.description ?? "-"}</td>
                  <td className="px-3 py-2.5">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5",
                        file || fulfilled ? "text-[#1E9E55]" : missing ? "text-danger" : "text-ink-muted",
                      )}
                    >
                      {file || fulfilled ? <CircleCheck className="size-4" /> : missing ? <CircleX className="size-4" /> : <CircleMinus className="size-4" />}
                      {file ? "Siap diupload" : fulfilled ? "Sudah terpenuhi" : missing ? "Belum diupload" : "Belum ada"}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    {file ? (
                      <div className="flex items-center gap-2">
                        <FileText className="size-4 shrink-0 text-primary" />
                        <span className="min-w-0 flex-1 break-all">
                          {file.name} <span className="whitespace-nowrap text-ink-muted">({sizeLabel(file.size)})</span>
                        </span>
                        <Button type="button" variant="ghost" size="icon-sm" aria-label={`Lihat ${document.name}`} onClick={() => preview(file)}>
                          <Eye className="size-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Hapus ${document.name}`}
                          className="text-danger hover:text-danger"
                          onClick={() => onChange(document.name, undefined)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    ) : fulfilled ? (
                      <span className="text-xs text-[#1E9E55]">Menggunakan dokumen yang telah tersimpan</span>
                    ) : (
                      <UploadButton document={document} onSelect={(selected) => onChange(document.name, selected)} />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="flex items-start gap-2 rounded-lg bg-neutral-surface p-3 text-sm text-ink-secondary">
        <Info className="mt-0.5 size-4 shrink-0 text-primary" />
        <span>
          Daftar dokumen mengikuti konfigurasi pipeline {entityLabel} (fase {stageName ?? "-"}{paymentLabel ? `, pembayaran ${paymentLabel}` : ""}).
          <br />
          Dokumen wajib harus diunggah sebelum {entityLabel.toLowerCase()} dapat disimpan.
        </span>
      </p>
    </>
  );
}
