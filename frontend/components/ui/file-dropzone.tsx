"use client";

import { FileText, FolderOpen, ImageIcon, Trash2 } from "lucide-react";
import { useId, useRef, useState } from "react";
import { ErrorText } from "@/components/ui/error-text";
import { LabelText } from "@/components/ui/label-text";
import { cn } from "@/lib/utils";

const formatSize = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/**
 * Area unggah satu file: seret-lepas atau klik. File terpilih tampil sebagai kartu dengan tombol hapus.
 * currentName: nama file tersimpan (mode ubah) yang ditampilkan bila belum ada file baru.
 */
export function FileDropzone({
  label,
  required,
  accept,
  file,
  onChange,
  currentName,
  hint,
  error,
  disabled,
}: {
  label?: string;
  required?: boolean;
  accept?: string;
  file: File | null;
  onChange: (file: File | null) => void;
  currentName?: string;
  hint?: string;
  error?: string | null;
  disabled?: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const pick = (files: FileList | null) => {
    if (!disabled && files?.[0]) onChange(files[0]);
  };
  const shownName = file?.name ?? currentName;
  const isImage = file ? file.type.startsWith("image/") : /\.(jpe?g|png|webp)$/i.test(currentName ?? "");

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
          pick(event.dataTransfer.files);
        }}
        className={cn(
          "mt-1.5 rounded-lg border border-dashed p-4 transition-colors",
          dragging ? "border-primary bg-primary-surface" : error ? "border-danger" : "border-neutral-main",
        )}
      >
        {shownName ? (
          <div className="flex items-center gap-3 rounded-lg bg-white px-4 py-3 shadow-sm ring-1 ring-neutral-border">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-danger-bg text-danger">
              {isImage ? <ImageIcon className="size-5" /> : <FileText className="size-5" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-ink" title={shownName}>
                {shownName}
              </p>
              <p className="text-sm text-ink-muted">{file ? formatSize(file.size) : "File tersimpan"}</p>
            </div>
            {file ? (
              <button
                type="button"
                aria-label={`Hapus file ${file.name}`}
                disabled={disabled}
                onClick={() => {
                  onChange(null);
                  if (input.current) input.current.value = "";
                }}
                className="cursor-pointer rounded-md p-1.5 text-danger hover:bg-danger-bg disabled:cursor-not-allowed"
              >
                <Trash2 className="size-5" />
              </button>
            ) : (
              <button type="button" disabled={disabled} onClick={() => input.current?.click()} className="cursor-pointer text-sm font-medium text-primary hover:underline">
                Ganti
              </button>
            )}
          </div>
        ) : (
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
        <input id={id} ref={input} type="file" accept={accept} className="sr-only" disabled={disabled} onChange={(event) => pick(event.target.files)} />
      </div>
      {error ? <ErrorText>{error}</ErrorText> : hint && <p className="mt-1 text-xs text-ink-tertiary">{hint}</p>}
    </div>
  );
}
