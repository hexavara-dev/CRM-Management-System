"use client";

import { FileText, FolderOpen, ImageIcon, Trash2 } from "lucide-react";
import { useId, useRef, useState } from "react";
import { ErrorText } from "@/components/ui/error-text";
import { LabelText } from "@/components/ui/label-text";
import { cn } from "@/lib/utils";

export const formatFileSize = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** Kartu satu file (nama, ukuran, ikon gambar/dokumen); dipakai di dropzone dan preview. */
export function FileCard({ name, size, type, onRemove, href }: { name: string; size?: number; type?: string; onRemove?: () => void; href?: string }) {
  const isImage = type ? type.startsWith("image/") : /\.(jpe?g|png|webp)$/i.test(name);
  const body = (
    <>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-danger-bg text-danger">
        {isImage ? <ImageIcon className="size-5" /> : <FileText className="size-5" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-ink" title={name}>
          {name}
        </p>
        {size !== undefined && <p className="text-sm text-ink-muted">{formatFileSize(size)}</p>}
      </div>
    </>
  );
  return (
    <div className="flex items-center gap-3 rounded-lg bg-white px-4 py-3 shadow-sm ring-1 ring-neutral-border">
      {href ? (
        <a href={href} target="_blank" rel="noreferrer" className="flex min-w-0 flex-1 items-center gap-3 hover:underline">
          {body}
        </a>
      ) : (
        body
      )}
      {onRemove && (
        <button type="button" aria-label={`Hapus file ${name}`} onClick={onRemove} className="cursor-pointer rounded-md p-1.5 text-danger hover:bg-danger-bg">
          <Trash2 className="size-5" />
        </button>
      )}
    </div>
  );
}

/**
 * Area unggah beberapa file sekaligus: seret-lepas atau klik untuk menambah. File terpilih tampil sebagai kartu dengan tombol hapus.
 * Validasi tipe/ukuran dilakukan pemanggil lewat `onChange`.
 */
export function MultiFileDropzone({
  label,
  required,
  accept,
  files,
  onChange,
  max = 5,
  hint,
  error,
  disabled,
}: {
  label?: string;
  required?: boolean;
  accept?: string;
  files: File[];
  onChange: (files: File[]) => void;
  max?: number;
  hint?: string;
  error?: string | null;
  disabled?: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const add = (list: FileList | null) => {
    if (disabled || !list?.length) return;
    onChange([...files, ...Array.from(list)].slice(0, max));
    if (input.current) input.current.value = "";
  };
  const full = files.length >= max;

  return (
    <div className="w-full">
      {label && (
        <LabelText htmlFor={id}>
          {label}
          {required && <span className="ml-1 text-destructive">*</span>}
        </LabelText>
      )}
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          add(event.dataTransfer.files);
        }}
        className={cn(
          "mt-1.5 space-y-3 rounded-lg border border-dashed p-4 transition-colors",
          dragging ? "border-primary bg-primary-surface" : error ? "border-danger" : "border-neutral-main",
        )}
      >
        {files.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2">
            {files.map((file, index) => (
              <FileCard key={`${file.name}-${index}`} name={file.name} size={file.size} type={file.type} onRemove={disabled ? undefined : () => onChange(files.filter((_, at) => at !== index))} />
            ))}
          </div>
        )}
        {!full && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => input.current?.click()}
            className="flex w-full cursor-pointer flex-col items-center gap-2 py-2 text-center text-sm text-ink disabled:cursor-not-allowed"
          >
            <FolderOpen className="size-9 text-neutral-main" />
            <span>
              Seret file ke sini atau klik untuk mengunggah,
              <br />
              atau <span className="font-medium text-primary-border">telusuri</span>.
            </span>
          </button>
        )}
        <input id={id} ref={input} type="file" accept={accept} multiple className="sr-only" disabled={disabled || full} onChange={(event) => add(event.target.files)} />
      </div>
      {error ? <ErrorText>{error}</ErrorText> : hint && <p className="mt-1 text-xs text-ink-tertiary">{hint}</p>}
    </div>
  );
}
