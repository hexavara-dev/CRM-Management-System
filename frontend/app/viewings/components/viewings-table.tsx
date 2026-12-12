"use client";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DataTable } from "@/components/ui/data-table";
import { WhatsAppLink } from "@/components/ui/whatsapp-link";
import {
  formatViewingTimeRange,
  getViewingCustomerName,
  getViewingProjectName,
  getViewingSalesName,
} from "@/lib/viewing-display";
import type { Pagination as PaginationMeta } from "@/types/api";
import type { Viewing } from "@/types/viewing";
import type { ColumnDef } from "@tanstack/react-table";
import { useMemo } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronsUpDown,
  MoreVertical,
  Pencil,
  Trash2,
} from "lucide-react";
import { ViewingStatusPill } from "./viewing-status-pill";

export type ViewingSortField =
  | "scheduledAt"
  | "customerName"
  | "phone"
  | "sales"
  | "status";
export type ViewingSortOrder = "asc" | "desc";

type ViewingsTableProps = {
  viewings: Viewing[];
  isLoading: boolean;
  isError?: boolean;
  meta?: PaginationMeta;
  page: number;
  limit: number;
  onPageChange: (page: number) => void;
  onLimitChange: (limit: number) => void;
  sortBy: ViewingSortField;
  sortOrder: ViewingSortOrder;
  onSortChange: (field: ViewingSortField) => void;
  onEdit: (viewing: Viewing) => void;
  onDelete: (viewing: Viewing) => void;
};

const DAY_MONTH_YEAR = new Intl.DateTimeFormat("id-ID", {
  month: "short",
  year: "numeric",
});
const WEEKDAY = new Intl.DateTimeFormat("id-ID", { weekday: "long" });


function SortableHead({
  label,
  field,
  sortBy,
  sortOrder,
  onSortChange,
}: {
  label: string;
  field: ViewingSortField;
  sortBy: ViewingSortField;
  sortOrder: ViewingSortOrder;
  onSortChange: (field: ViewingSortField) => void;
}) {
  const isActive = sortBy === field;
  const Icon = !isActive
    ? ChevronsUpDown
    : sortOrder === "asc"
      ? ArrowUp
      : ArrowDown;
  return (
    <button
      type="button"
      onClick={() => onSortChange(field)}
      className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium"
      aria-label={`Urutkan berdasarkan ${label}`}
    >
      {label}
      <Icon className="h-3 w-3 text-muted-foreground" />
    </button>
  );
}

export function ViewingsTable({
  viewings,
  isLoading,
  isError,
  meta,
  page,
  limit,
  onPageChange,
  onLimitChange,
  sortBy,
  sortOrder,
  onSortChange,
  onEdit,
  onDelete,
}: ViewingsTableProps) {
  const sortProps = { sortBy, sortOrder, onSortChange };
  // Sort dilakukan server; header kolom memakai tombol sort sendiri.
  const columns = useMemo<ColumnDef<Viewing>[]>(
    () => [
      {
        id: "scheduledAt",
        header: () => <SortableHead label="Tanggal Visit" field="scheduledAt" {...sortProps} />,
        cell: ({ row }) => {
          const date = new Date(row.original.scheduledAt);
          return (
            <div className="leading-tight whitespace-nowrap">
              <div className="font-semibold">
                {date.getDate()} {DAY_MONTH_YEAR.format(date)}
              </div>
              <div className="text-[10px] text-muted-foreground">{WEEKDAY.format(date)}</div>
            </div>
          );
        },
      },
      {
        id: "customerName",
        header: () => <SortableHead label="Nama Customer" field="customerName" {...sortProps} />,
        cell: ({ row }) => (
          <span className="block max-w-40 truncate font-medium" title={getViewingCustomerName(row.original)}>
            {getViewingCustomerName(row.original)}
          </span>
        ),
      },
      {
        id: "phone",
        header: () => <SortableHead label="No. Telepon" field="phone" {...sortProps} />,
        cell: ({ row }) => <WhatsAppLink phone={row.original.customer?.phoneNumber} className="whitespace-nowrap" />,
      },
      {
        id: "sales",
        header: () => <SortableHead label="Sales" field="sales" {...sortProps} />,
        cell: ({ row }) => (
          <span className="block max-w-32 truncate whitespace-nowrap" title={getViewingSalesName(row.original)}>
            {getViewingSalesName(row.original)}
          </span>
        ),
      },
      {
        id: "project",
        header: "Project",
        cell: ({ row }) => (
          <span className="block max-w-44 truncate" title={getViewingProjectName(row.original)}>
            {getViewingProjectName(row.original)}
          </span>
        ),
      },
      {
        id: "time",
        header: "Waktu",
        cell: ({ row }) => <span className="whitespace-nowrap">{formatViewingTimeRange(row.original)}</span>,
      },
      {
        id: "status",
        header: () => <SortableHead label="Status" field="status" {...sortProps} />,
        cell: ({ row }) => <ViewingStatusPill status={row.original.status} />,
      },
      {
        id: "actions",
        header: () => <span className="block text-center">Aksi</span>,
        cell: ({ row }) => (
          <div className="text-center">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" size="icon" className="size-7" aria-label="Aksi visit">
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => onEdit(row.original)}>
                  <Pencil className="h-4 w-4" />
                  Ubah Visit
                </DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onSelect={() => onDelete(row.original)}>
                  <Trash2 className="h-4 w-4" />
                  Hapus Visit
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sortBy, sortOrder, onSortChange, onEdit, onDelete],
  );

  return (
    <DataTable
      columns={columns}
      data={viewings}
      isLoading={isLoading}
      errorMessage={isError ? "Gagal memuat jadwal visit. Coba muat ulang halaman." : undefined}
      showColumnSelector={false}
      className="lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:gap-2"
      tableContainerClassName="lg:min-h-0 lg:flex-1 [&_th]:!px-2.5 [&_td]:!px-2.5 [&_td]:!py-2 [&_th]:!text-[11px] [&_td]:!text-xs"
      serverPagination={{
        meta: meta ?? { total: viewings.length, page, limit, totalPages: 1 },
        page,
        limit,
        onPageChange,
        onLimitChange,
        isLoading,
      }}
    />
  );
}
