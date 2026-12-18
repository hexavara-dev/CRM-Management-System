"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Pencil, RotateCcw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTable } from "@/components/ui/data-table";
import { WhatsAppLink } from "@/components/ui/whatsapp-link";
import type { ArchiveResponse } from "@/hooks/use-lead-archive";
import { activityColor } from "@/hooks/use-lead-activity-types";
import type { ArchivedLead } from "@/types/lead";

/** Warna badge kategori arsip dari preset warna pengaturan. */
export const categoryStyle = (color?: string) => {
  const preset = activityColor(color ?? "gray");
  return { backgroundColor: preset.bg, color: preset.text };
};

function dateTime(value?: string | null) {
  return value ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "-";
}

function TextCell({ value, className = "max-w-36" }: { value?: string | null; className?: string }) {
  return <span className={`block truncate ${className}`} title={value ?? undefined}>{value || "-"}</span>;
}

/** Tabel arsip Lead dengan pilihan baris, aksi per Lead, dan pagination server. */
export function ArchiveTable({
  rows,
  meta,
  page,
  limit,
  isLoading,
  isMutating,
  selected,
  onSelectedChange,
  onPageChange,
  onLimitChange,
  onReactivate,
  onEditCategory,
  onDelete,
}: {
  rows: ArchivedLead[];
  meta?: ArchiveResponse["meta"];
  page: number;
  limit: number;
  isLoading: boolean;
  isMutating: boolean;
  selected: string[];
  onSelectedChange: (ids: string[]) => void;
  onPageChange: (page: number) => void;
  onLimitChange: (limit: number) => void;
  onReactivate: (lead: ArchivedLead) => void;
  onEditCategory: (lead: ArchivedLead) => void;
  onDelete: (lead: ArchivedLead) => void;
}) {
  const columns = useMemo<ColumnDef<ArchivedLead>[]>(() => {
    const allSelected = rows.length > 0 && rows.every((row) => selected.includes(row.id));
    const toggle = (id: string, checked: boolean) =>
      onSelectedChange(checked ? [...new Set([...selected, id])] : selected.filter((item) => item !== id));
    return [
      {
        id: "select",
        header: () => <Checkbox checked={allSelected} onCheckedChange={(checked) => onSelectedChange(checked === true ? rows.map((row) => row.id) : [])} aria-label="Pilih semua Lead" />,
        cell: ({ row }) => <Checkbox checked={selected.includes(row.original.id)} onCheckedChange={(checked) => toggle(row.original.id, checked === true)} aria-label={`Pilih ${row.original.name}`} />,
      },
      {
        id: "name",
        header: "Nama Leads",
        cell: ({ row }) => (
          <Link title={row.original.name} href={`/leads/${row.original.id}`} className="block max-w-40 truncate font-medium text-[#141B34] hover:text-[#0B63F6] hover:underline">
            {row.original.name}
          </Link>
        ),
      },
      { id: "phone", header: "No. HP", cell: ({ row }) => <WhatsAppLink phone={row.original.customer.phoneNumber} className="whitespace-nowrap" /> },
      { id: "project", header: "Project", cell: ({ row }) => <TextCell value={row.original.project?.name} /> },
      { id: "source", header: "Sumber Leads", cell: ({ row }) => <TextCell value={row.original.source?.name} className="max-w-28" /> },
      { id: "stage", header: "Fase Terakhir", cell: ({ row }) => <TextCell value={row.original.stage?.name} className="max-w-28" /> },
      {
        id: "category",
        header: "Alasan Arsip",
        cell: ({ row }) => {
          const category = row.original.archiveCategory;
          return (
            <Badge style={categoryStyle(category?.color)} className="h-auto max-w-[13rem] items-start rounded-lg border-0 px-1.5 py-1 text-left text-[10px]">
              <span className="grid gap-0.5 whitespace-normal">
                <span className="font-semibold">{category?.name ?? "-"}</span>
                {row.original.archiveReason && <span className="text-[10px] font-normal leading-3 opacity-85">({row.original.archiveReason})</span>}
              </span>
            </Badge>
          );
        },
      },
      { id: "archivedAt", header: "Tanggal Diarsipkan", cell: ({ row }) => <span className="whitespace-nowrap">{dateTime(row.original.archivedAt)}</span> },
      {
        id: "actions",
        header: "Aksi",
        cell: ({ row }) => {
          const lead = row.original;
          const isDealLost = !!lead.archiveCategory?.isSystem;
          return (
            <div className="flex gap-0.5">
              <Button size="icon-sm" variant="ghost" title={isDealLost ? "Deal Lost tidak dapat diaktifkan langsung" : "Aktifkan kembali"} aria-label={`Aktifkan kembali ${lead.name}`} disabled={isMutating || isDealLost} onClick={() => onReactivate(lead)}><RotateCcw /></Button>
              <Button size="icon-sm" variant="ghost" title={isDealLost ? "Kategori dikelola workflow Deal" : "Ubah kategori"} aria-label={`Ubah kategori ${lead.name}`} disabled={isMutating || isDealLost} onClick={() => onEditCategory(lead)}><Pencil /></Button>
              <Button size="icon-sm" variant="ghost" title={lead.hasDeals ? "Lead dengan Deal tidak dapat dihapus permanen" : "Hapus permanen"} aria-label={`Hapus permanen ${lead.name}`} disabled={isMutating || lead.hasDeals} onClick={() => onDelete(lead)}><Trash2 className="text-destructive" /></Button>
            </div>
          );
        },
      },
    ];
  }, [rows, selected, isMutating, onSelectedChange, onReactivate, onEditCategory, onDelete]);

  return (
    <DataTable
      columns={columns}
      data={rows}
      isLoading={isLoading}
      showColumnSelector={false}
      className="lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:gap-2"
      tableContainerClassName="lg:min-h-0 lg:flex-1 [&_th]:!px-2.5 [&_td]:!px-2.5 [&_td]:!py-2 [&_th]:!text-[11px] [&_td]:!text-xs"
      serverPagination={{
        meta: meta ?? { total: rows.length, page, limit, totalPages: 1 },
        page,
        limit,
        onPageChange,
        onLimitChange,
        isLoading,
      }}
    />
  );
}
