"use client";

import { CalendarRange, EllipsisVertical, Paperclip, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { TablePagination } from "@/components/ui/table-pagination";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { type CostAddendumRow, useCostAddendumMutations, useCostAddendums } from "@/hooks/use-cost-addendums";
import { errorMessage } from "@/hooks/use-projects";
import { formatRupiah } from "@/lib/helper";
import { cn } from "@/lib/utils";
import { AddendumDialog } from "./addendum-dialog";
import { SectionCard } from "@/components/SectionCard";

const PAGE_SIZE = 10;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const formatDate = (date: string) => `${Number(date.slice(8))} ${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;

/** Badge perubahan nilai kontrak terhadap nilai sebelumnya: hijau naik, merah turun, "—" bila sama. */
function ChangeBadge({ row }: { row: CostAddendumRow }) {
  const change = Number(row.change);
  if (change === 0) return <span className="text-ink-subtle">—</span>;
  const percent = row.changePercent === null ? null : Number(row.changePercent);
  const text = percent === null ? `${change > 0 ? "+" : "−"}${formatRupiah(Math.abs(change))}` : `${percent > 0 ? "+" : ""}${percent.toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`;
  return (
    <span
      title={`${change > 0 ? "Naik" : "Turun"} ${formatRupiah(Math.abs(change))} dari nilai sebelumnya`}
      className={cn("rounded-full px-2 py-0.5 text-xs font-medium", change > 0 ? "bg-success-bg text-success" : "bg-danger-bg text-danger")}
    >
      {text}
    </span>
  );
}

/** Tab Adendum: riwayat perubahan kontrak. `dialog` dikendalikan halaman agar tombol "Add Adendum" bisa di samping tab. */
export function AddendumTab({
  projectId,
  canManage,
  dialog,
  onDialog,
}: {
  projectId: string;
  canManage: boolean;
  dialog: { addendum?: CostAddendumRow } | null;
  onDialog: (dialog: { addendum?: CostAddendumRow } | null) => void;
}) {
  const list = useCostAddendums(projectId);
  const { remove } = useCostAddendumMutations(projectId);
  const [page, setPage] = useState(1);
  const [deleting, setDeleting] = useState<CostAddendumRow | null>(null);
  const rows = list.data?.addendums ?? [];
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, totalPages);
  const shown = rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const nextNumber = `ADD-${String(rows.length + 1).padStart(3, "0")}`;

  return (
    <SectionCard icon={CalendarRange} title="Adendum" subtitle="Riwayat perubahan kontrak, nilai maupun lingkup pekerjaan">
      {list.isLoading ? (
        <div className="rounded-xl border border-neutral-border py-12 text-center text-sm text-ink-muted">Memuat adendum...</div>
      ) : list.isError ? (
        <div className="rounded-xl border border-dashed border-neutral-border py-12 text-center text-sm text-ink-muted">
          {errorMessage(list.error, "Gagal memuat adendum.")}
          <button type="button" className="ml-1 cursor-pointer font-medium text-danger underline" onClick={() => list.refetch()}>
            Coba lagi
          </button>
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-neutral-border py-12 text-center text-sm text-ink-muted">
          Belum ada adendum. {canManage ? "Klik Add Adendum untuk mencatat perubahan kontrak." : ""}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-xl border border-neutral-border">
            <Table className="min-w-[920px]">
              <TableHeader>
                <TableRow className="bg-primary-surface/50 [&>th]:border-r [&>th]:border-neutral-border [&>th:last-child]:border-r-0 [&>th]:font-semibold [&>th]:text-ink">
                  <TableHead className="w-14">No.</TableHead>
                  <TableHead>Nomor Adendum</TableHead>
                  <TableHead>Tanggal</TableHead>
                  <TableHead>Perubahan</TableHead>
                  <TableHead>Nilai Kontrak</TableHead>
                  <TableHead>Dokumen</TableHead>
                  {canManage && <TableHead className="w-16 text-center">Action</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((row) => (
                  <TableRow key={row.id} className="[&>td]:border-r [&>td]:border-neutral-border [&>td:last-child]:border-r-0 [&>td]:py-3">
                    <TableCell className="tabular-nums">{row.no}</TableCell>
                    <TableCell className="font-medium whitespace-nowrap">{row.number}</TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums">{formatDate(row.date)}</TableCell>
                    <TableCell className="max-w-sm">
                      <ul className="list-disc space-y-0.5 pl-4">
                        {row.changes.map((change, index) => (
                          <li key={index} className="break-words">
                            {change}
                          </li>
                        ))}
                      </ul>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <span className="tabular-nums">{formatRupiah(Number(row.contractValue))}</span>
                        <ChangeBadge row={row} />
                      </div>
                    </TableCell>
                    <TableCell>
                      {row.document ? (
                        <Button asChild variant="outline" className="text-primary hover:text-primary">
                          <a href={row.document.url} target="_blank" rel="noreferrer" title={row.document.name}>
                            <Paperclip className="size-4" /> Lihat Dokumen
                          </a>
                        </Button>
                      ) : (
                        <span className="text-ink-subtle">-</span>
                      )}
                    </TableCell>
                    {canManage && (
                      <TableCell className="text-center">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button type="button" variant="outline" size="icon" aria-label={`Aksi ${row.number}`}>
                              <EllipsisVertical className="size-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => onDialog({ addendum: row })}>
                              <Pencil className="size-4" /> Ubah
                            </DropdownMenuItem>
                            <DropdownMenuItem className="text-danger focus:text-danger" onSelect={() => setDeleting(row)}>
                              <Trash2 className="size-4" /> Hapus
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <TablePagination page={current} limit={PAGE_SIZE} total={rows.length} totalPages={totalPages} rowCount={shown.length} onPageChange={setPage} noun="data" />
        </div>
      )}

      {dialog && <AddendumDialog projectId={projectId} addendum={dialog.addendum} nextNumber={nextNumber} onClose={() => onDialog(null)} />}
      <ConfirmModal
        isOpen={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await remove.mutateAsync(deleting.id);
            setDeleting(null);
          } catch {
            // Pesan error ditampilkan oleh mutation.
          }
        }}
        title="Hapus Adendum"
        description={deleting ? `Hapus ${deleting.number}${deleting.document ? " beserta dokumennya" : ""}? Nilai kontrak akan dihitung ulang dari adendum yang tersisa.` : ""}
        confirmLabel="Hapus"
        loading={remove.isPending}
      />
    </SectionCard>
  );
}
