"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Eye, MoreVertical, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";

import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { WhatsAppLink } from "@/components/ui/whatsapp-link";
import type { LostDealRow } from "@/hooks/use-deal-lost-requests";
import { formatRupiah, formatRupiahCompact } from "@/lib/helper";
import type { DealLostRequestStatus } from "@/types/deal";

export const LOST_STATUS_LABELS: Record<DealLostRequestStatus, string> = {
  PENDING: "Menunggu Verifikasi",
  APPROVED: "Disetujui (Lost)",
  REJECTED: "Ditolak",
};
export const STATUS_CLASS: Record<DealLostRequestStatus, string> = {
  PENDING: "bg-[#FFFAEB] text-[#B54708]",
  APPROVED: "bg-[#FEF3F2] text-[#B42318]",
  REJECTED: "bg-[#F2F4F7] text-[#344054]",
};

const dateTime = (value?: string | null) =>
  value ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "-";
const personName = (user?: { name?: string | null; email: string } | null) => user?.name || user?.email || "-";
export const customerName = (row: LostDealRow) =>
  [row.deal?.customer?.firstName, row.deal?.customer?.lastName].filter(Boolean).join(" ") || "-";

/** Tabel pengajuan Lost Deal dengan pagination server. */
export function LostTable({
  rows, total, page, limit, isLoading, canReview, currentUserId, onPageChange, onLimitChange, onReview,
}: {
  rows: LostDealRow[];
  total: number;
  page: number;
  limit: number;
  isLoading: boolean;
  canReview: boolean;
  currentUserId?: string;
  onPageChange: (page: number) => void;
  onLimitChange: (limit: number) => void;
  onReview: (row: LostDealRow) => void;
}) {
  const columns = useMemo<ColumnDef<LostDealRow>[]>(() => [
    {
      id: "deal",
      header: "Deal / Customer",
      cell: ({ row }) => {
        const deal = row.original.deal;
        return (
          <div className="min-w-0">
            {deal ? (
              <Link href={`/deals/${deal.id}`} className="block max-w-44 truncate font-medium text-[#141B34] hover:text-[#0B63F6] hover:underline" title={customerName(row.original)}>
                {customerName(row.original)}
              </Link>
            ) : "-"}
            <span className="block truncate text-[11px] text-[#667085]">{deal?.refCode || "-"}</span>
          </div>
        );
      },
    },
    { id: "phone", header: "No. HP", cell: ({ row }) => <WhatsAppLink phone={row.original.deal?.customer?.phoneNumber} className="whitespace-nowrap" /> },
    {
      id: "unit",
      header: "Project / Unit",
      cell: ({ row }) => {
        const unit = row.original.deal?.unit;
        return (
          <div className="max-w-40 min-w-0">
            <span className="block truncate">{unit?.variant?.product?.name || "-"}</span>
            <span className="block truncate text-[11px] text-[#667085]">{unit ? unit.name || unit.code : ""}</span>
          </div>
        );
      },
    },
    {
      id: "amount",
      header: "Nilai Deal",
      cell: ({ row }) => {
        const value = Number(row.original.deal?.amount ?? row.original.deal?.expectedAmount ?? 0);
        return <span className="whitespace-nowrap font-medium" title={formatRupiah(value)}>{value ? formatRupiahCompact(value) : "-"}</span>;
      },
    },
    {
      id: "reason",
      header: "Alasan",
      cell: ({ row }) => (
        <div className="max-w-48 min-w-0">
          <span className="block truncate font-medium" title={row.original.reason}>{row.original.reason}</span>
          <span className="block truncate text-[11px] text-[#667085]" title={row.original.chronology}>{row.original.chronology}</span>
        </div>
      ),
    },
    {
      id: "requested",
      header: "Diajukan",
      cell: ({ row }) => (
        <div className="min-w-0">
          <span className="block max-w-32 truncate">{personName(row.original.requestedBy)}</span>
          <span className="block whitespace-nowrap text-[11px] text-[#667085]">{dateTime(row.original.requestedAt)}</span>
        </div>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) => (
        <span className={`inline-flex whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium ${STATUS_CLASS[row.original.status]}`}>
          {LOST_STATUS_LABELS[row.original.status]}
        </span>
      ),
    },
    {
      id: "reviewed",
      header: "Diverifikasi",
      cell: ({ row }) =>
        row.original.reviewedBy ? (
          <div className="min-w-0">
            <span className="block max-w-32 truncate">{personName(row.original.reviewedBy)}</span>
            <span className="block whitespace-nowrap text-[11px] text-[#667085]">{dateTime(row.original.reviewedAt)}</span>
          </div>
        ) : (
          <span className="text-[#98A2B3]">-</span>
        ),
    },
    {
      id: "actions",
      header: () => <span className="sr-only">Aksi</span>,
      cell: ({ row }) => {
        const item = row.original;
        const ownRequest = item.requestedBy.id === currentUserId;
        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="size-7" aria-label={`Aksi ${customerName(item)}`}>
                <MoreVertical className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {item.deal && (
                <DropdownMenuItem asChild>
                  <Link href={`/deals/${item.deal.id}`}><Eye /> Lihat Detail Deal</Link>
                </DropdownMenuItem>
              )}
              {item.status === "PENDING" && (
                <DropdownMenuItem
                  disabled={!canReview || ownRequest}
                  title={!canReview ? "Anda tidak memiliki akses verifikasi" : ownRequest ? "Pengaju tidak dapat memverifikasi pengajuannya sendiri" : undefined}
                  onSelect={() => onReview(item)}
                >
                  <ShieldCheck /> {item.status === "PENDING" && (!canReview || ownRequest) ? "Verifikasi (tidak tersedia)" : "Verifikasi"}
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        );
      },
    },
  ], [canReview, currentUserId, onReview]);

  return (
    <DataTable
      columns={columns}
      data={rows}
      isLoading={isLoading}
      showColumnSelector={false}
      className="lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:gap-2"
      tableContainerClassName="lg:min-h-0 lg:flex-1 [&_th]:!px-2.5 [&_td]:!px-2.5 [&_td]:!py-2 [&_th]:!text-[11px] [&_td]:!text-xs"
      serverPagination={{
        meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
        page,
        limit,
        onPageChange,
        onLimitChange,
        isLoading,
      }}
    />
  );
}
