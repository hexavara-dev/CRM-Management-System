"use client";

import { useState } from "react";
import { Archive, ArrowDown, ArrowUp, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { ConfigHeader, ConfigShell } from "../config-header";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { activityColor } from "@/hooks/use-lead-activity-types";
import {
  type LeadArchiveCategory,
  useDeleteLeadArchiveCategory,
  useLeadArchiveCategories,
  useReorderLeadArchiveCategories,
} from "@/hooks/use-lead-archive-categories";
import { errorMessage } from "@/hooks/use-projects";
import { cn } from "@/lib/utils";
import { ArchiveCategoryDialog } from "./category-dialog";

function CategoryBadge({ name, color }: { name: string; color: string }) {
  const preset = activityColor(color);
  return (
    <span className="inline-flex rounded-md px-2.5 py-1 text-sm font-medium" style={{ backgroundColor: preset.bg, color: preset.text }}>
      {name}
    </span>
  );
}

export default function LeadsArchiveCategoryPage() {
  const { user } = useAuth();
  const canWrite = user?.role === "owner";

  const [query, setQuery] = useState("");
  const [dialog, setDialog] = useState<{ open: boolean; category?: LeadArchiveCategory }>({ open: false });
  const [deleting, setDeleting] = useState<LeadArchiveCategory>();

  const categories = useLeadArchiveCategories();
  const reorder = useReorderLeadArchiveCategories();
  const remove = useDeleteLeadArchiveCategory();

  const all = categories.data ?? [];
  const search = query.trim().toLowerCase();
  const rows = search ? all.filter((category) => category.name.toLowerCase().includes(search)) : all;
  // Urutan hanya bisa diubah saat daftar lengkap tampil (tanpa pencarian).
  const canReorder = canWrite && !search && !reorder.isPending;

  const move = (index: number, offset: -1 | 1) => {
    const ids = all.map((category) => category.id);
    const target = index + offset;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    reorder.mutate(ids);
  };

  return (
    <ConfigShell fill>
      <div className="space-y-4 p-4 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
        <ConfigHeader
          icon={Archive}
          description="Atur kategori yang dipilih saat Lead diarsipkan manual. Lead dari Deal yang ditandai Lost otomatis masuk arsip Deal Lost."
          actions={
            canWrite && (
              <Button type="button" onClick={() => setDialog({ open: true })} className="bg-[#1980C0] text-white hover:bg-[#166ea6]">
                <Plus className="size-4" />
                Tambah Kategori
              </Button>
            )
          }
        />

        <section className="space-y-4 rounded-xl border border-[#E4E4E7] bg-white p-4 sm:p-5 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
          <div className="relative sm:w-80">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-[#6b6b6b]" />
            <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari nama kategori" className="h-9 pl-8" />
          </div>

          {categories.isLoading ? (
            <Skeleton className="h-60 rounded-xl" />
          ) : categories.isError ? (
            <div className="rounded-xl border border-dashed border-[#D64545]/40 py-12 text-center text-sm text-[#D64545]">
              {errorMessage(categories.error, "Gagal memuat kategori arsip.")}
            </div>
          ) : rows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E4E4E7] py-12 text-center text-sm text-[#6b6b6b]">
              {search ? "Tidak ada kategori yang cocok dengan pencarian." : `Belum ada kategori arsip.${canWrite ? " Klik Tambah Kategori untuk menambahkan." : ""}`}
            </div>
          ) : (
            <div className={cn("overflow-hidden rounded-xl border border-[#E4E4E7] lg:flex lg:min-h-0 lg:flex-1 lg:flex-col [&>div]:min-h-0 [&>div]:flex-1", categories.isFetching && "opacity-70")}>
              <Table>
                <TableHeader>
                  <TableRow className="bg-[#F8FAFC]">
                    {canWrite && <TableHead className="w-20 text-center">Urutan</TableHead>}
                    <TableHead>Nama Kategori</TableHead>
                    <TableHead className="w-32 text-center">Lead Terarsip</TableHead>
                    <TableHead className="w-28 text-center">Status</TableHead>
                    {canWrite && <TableHead className="w-24 text-center">Aksi</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((category, index) => (
                    <TableRow key={category.id}>
                      {canWrite && (
                        <TableCell>
                          <div className="flex justify-center gap-0.5">
                            <Button type="button" variant="ghost" size="icon-sm" aria-label={`Naikkan ${category.name}`} disabled={!canReorder || index === 0} onClick={() => move(index, -1)}>
                              <ArrowUp className="size-4" />
                            </Button>
                            <Button type="button" variant="ghost" size="icon-sm" aria-label={`Turunkan ${category.name}`} disabled={!canReorder || index === rows.length - 1} onClick={() => move(index, 1)}>
                              <ArrowDown className="size-4" />
                            </Button>
                          </div>
                        </TableCell>
                      )}
                      <TableCell className="whitespace-normal">
                        <CategoryBadge name={category.name} color={category.color} />
                      </TableCell>
                      <TableCell className="text-center tabular-nums">{category.leadCount}</TableCell>
                      <TableCell className="text-center">
                        <span className={cn("rounded-md px-2 py-1 text-xs font-medium", category.isActive ? "bg-[#E6F6EC] text-[#1E9E55]" : "bg-[#F3F4F6] text-[#6b6b6b]")}>
                          {category.isActive ? "Aktif" : "Nonaktif"}
                        </span>
                      </TableCell>
                      {canWrite && (
                        <TableCell>
                          <div className="flex justify-center gap-1">
                            <Button type="button" variant="ghost" size="icon-sm" aria-label={`Edit ${category.name}`} onClick={() => setDialog({ open: true, category })}>
                              <Pencil className="size-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Hapus ${category.name}`}
                              title={category.leadCount > 0 ? "Sudah dipakai Lead terarsip; nonaktifkan saja" : undefined}
                              disabled={category.leadCount > 0}
                              className="text-[#D64545] hover:text-[#D64545]"
                              onClick={() => setDeleting(category)}
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          <p className="text-sm text-[#475467]">{all.length} kategori</p>
        </section>
      </div>

      {canWrite && (
        <ArchiveCategoryDialog open={dialog.open} category={dialog.category} onOpenChange={(open) => setDialog((d) => ({ ...d, open }))} />
      )}
      <ConfirmModal
        isOpen={!!deleting}
        onClose={() => setDeleting(undefined)}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(undefined) })}
        title="Hapus kategori arsip?"
        description={deleting ? `"${deleting.name}" akan dihapus permanen.` : ""}
        loading={remove.isPending}
      />
    </ConfigShell>
  );
}
