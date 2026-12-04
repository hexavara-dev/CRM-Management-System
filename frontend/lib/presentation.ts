/** Berkas presentasi project: tipe yang diterima backend dan cara menampilkannya. */
const TYPE_BY_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

export const PRESENTATION_ACCEPT = [...new Set(Object.values(TYPE_BY_EXTENSION))].join(",");
export const PRESENTATION_MAX_BYTES = 10 * 1024 * 1024;
export const PRESENTATION_HINT = "PDF, JPG, PNG, WebP, PPT, atau PPTX; maksimal 10 MB.";

export type PresentationKind = "pdf" | "image" | "other";

export interface ProjectPresentation {
  url: string;
  name: string;
  mimeType: string | null;
}

function extensionOf(name: string) {
  const dot = name.lastIndexOf(".");
  return dot < 0 ? "" : name.slice(dot + 1).toLowerCase();
}

/** Jenis tampilan: PDF dan gambar bisa dipratinjau, selebihnya hanya bisa diunduh. */
export function presentationKind(presentation: Pick<ProjectPresentation, "name" | "mimeType">): PresentationKind {
  const mime = presentation.mimeType ?? TYPE_BY_EXTENSION[extensionOf(presentation.name)] ?? "";
  if (mime === "application/pdf") return "pdf";
  if (mime.startsWith("image/")) return "image";
  return "other";
}

/**
 * Memeriksa berkas pilihan user. Browser sering mengosongkan `type` untuk .ppt/.pptx,
 * jadi tipenya dilengkapi dari ekstensi agar backend tidak menolaknya.
 * Mengembalikan pesan error, atau berkas yang siap dikirim.
 */
export function preparePresentationFile(file: File): { file: File } | { error: string } {
  const byExtension = TYPE_BY_EXTENSION[extensionOf(file.name)];
  const allowed = Object.values(TYPE_BY_EXTENSION);
  if (!byExtension || (file.type && !allowed.includes(file.type))) {
    return { error: `Format tidak didukung. Gunakan ${PRESENTATION_HINT}` };
  }
  if (file.size > PRESENTATION_MAX_BYTES) return { error: "Ukuran berkas maksimal 10 MB." };
  if (file.size === 0) return { error: "Berkas kosong." };
  if (file.type) return { file };
  return { file: new File([file], file.name, { type: byExtension, lastModified: file.lastModified }) };
}

export function formatFileSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
