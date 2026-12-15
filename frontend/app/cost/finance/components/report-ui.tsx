import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { formatRupiah } from "@/lib/helper";
import { cn } from "@/lib/utils";

/** Komponen bersama halaman Buku Besar & Laporan Keuangan (gaya mockup Finance). */

/** Tanggal lokal sebagai YYYY-MM-DD (tanpa geser zona waktu). */
export const dateValue = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
export const shortDate = (date: Date) => date.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

type SummaryTone = "default" | "highlight" | "success" | "danger" | "info";
const TONE: Record<SummaryTone, { card: string; value: string }> = {
  default: { card: "border-neutral-border bg-white", value: "text-primary-pressed" },
  highlight: { card: "border-primary/30 bg-primary-surface", value: "text-primary-pressed" },
  success: { card: "border-success bg-white", value: "text-success" },
  danger: { card: "border-danger bg-white", value: "text-danger" },
  info: { card: "border-primary bg-white", value: "text-primary" },
};

/** Kartu ringkasan nominal: label kecil + nominal tebal. */
export function SummaryCard({ label, value, tone = "default", note, loading }: { label: string; value: string | undefined; tone?: SummaryTone; note?: string; loading?: boolean }) {
  return (
    <div className={cn("min-w-0 rounded-lg border px-3 py-2.5", TONE[tone].card)}>
      <p className="text-xs text-ink-secondary">{label}</p>
      {loading ? <Skeleton className="mt-1 h-6 w-32" /> : <p className={cn("mt-0.5 truncate text-lg font-bold tabular-nums", TONE[tone].value)}>{formatRupiah(Number(value ?? 0))}</p>}
      {note && <p className="mt-0.5 truncate text-xs text-ink-muted">{note}</p>}
    </div>
  );
}

/** Kelas tombol filter: seluruh kotak adalah pemicu, jadi panel dropdown selebar kotak. */
export const FILTER_BOX = "h-full min-h-11 w-full gap-2.5 rounded-lg border border-neutral-border bg-white px-3 py-1.5 text-sm font-medium text-primary-pressed shadow-none";

/** Isi tombol filter: ikon, label kecil, lalu nilai terpilih. */
export function FilterFace({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: ReactNode }) {
  return (
    <>
      <Icon className="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
      <span className="min-w-0 flex-1 text-left">
        <span className="block text-[11px] leading-4 font-normal text-ink-muted">{label}</span>
        <span className="block truncate">{children}</span>
      </span>
    </>
  );
}

/** Wadah baris filter (latar abu-abu, satu baris di desktop). */
export function FilterBar({ children }: { children: ReactNode }) {
  return <section className="flex flex-col gap-2 rounded-xl bg-neutral-surface p-2 lg:flex-row lg:items-stretch">{children}</section>;
}

/** Unduh berkas hasil export. */
export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}
