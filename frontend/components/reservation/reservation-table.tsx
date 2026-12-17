import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { MoreVertical } from "lucide-react";
import Link from "next/link";
import { TablePagination } from "@/components/ui/table-pagination";
import type { Reservation, ReservationStatus } from "./reservation-types";

const currencyFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function formatReservationDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : dateFormatter.format(date);
}

const statusStyles: Record<ReservationStatus, string> = {
  Aktif: "bg-success-bg text-success",
  "Menunggu Pembayaran": "bg-warning-bg text-amber-700",
  Kedaluwarsa: "bg-danger-bg text-danger",
  Dibatalkan: "bg-gray-100 text-gray-600",
  Selesai: "bg-info-bg text-info",
};

/** Reservasi yang sudah selesai, dibatalkan, atau kedaluwarsa tidak berjalan lagi: tampil bergaris seperti unit Sold. */
const CLOSED_STATUSES = new Set(["COMPLETED", "CANCELLED", "EXPIRED"]);
const isClosed = (reservation: Reservation) => CLOSED_STATUSES.has(reservation.statusCode);

function StatusBadge({ status }: { status: ReservationStatus }) {
  return (
    <Badge className={cn("border-0 text-[10px]", statusStyles[status])}>
      {status}
    </Badge>
  );
}

function SalesCell({ sales }: { sales: Reservation["sales"] }) {
  return (
    <span className="whitespace-nowrap font-medium text-slate-700">
      {sales.name}
    </span>
  );
}

/** Penanda reservasi yang dibuat dan dikelola otomatis oleh Deal. */
function DealBadge() {
  return (
    <Badge variant="outline" className="border-brand-300 bg-primary-surface text-brand-700" title="Status, unit, dan harga mengikuti Deal">
      Dari Deal
    </Badge>
  );
}

function RowActions({ reservation, onDetail, onEdit }: { reservation: Reservation; onDetail: (reservation: Reservation) => void; onEdit: (reservation: Reservation) => void }) {
  const unit = reservation.unit;
  return (
    <div className="flex items-center justify-end gap-0.5">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="size-11 lg:size-6"
            aria-label={`Aksi lain untuk unit ${unit}`}
            onClick={(event) => event.stopPropagation()}
          >
            <MoreVertical data-icon="inline-start" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" onClick={(event) => event.stopPropagation()}>
          <DropdownMenuGroup>
            <DropdownMenuItem onSelect={() => onDetail(reservation)}>Lihat detail</DropdownMenuItem>
            {reservation.fromDeal && reservation.leadId ? (
              <DropdownMenuItem asChild>
                <Link href={`/deals/${reservation.leadId}`}>Buka deal</Link>
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onSelect={() => onEdit(reservation)}>Ubah reservasi</DropdownMenuItem>
            )}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

type ReservationTableProps = {
  reservations: Reservation[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onDetail: (reservation: Reservation) => void;
  onEdit: (reservation: Reservation) => void;
  isLoading?: boolean;
};

export function ReservationTable({
  reservations,
  total,
  page,
  pageSize,
  totalPages,
  onPageChange,
  onDetail,
  onEdit,
  isLoading = false,
}: ReservationTableProps) {

  if (isLoading) {
    return (
      <div className="grid gap-2 p-4">
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="h-12 rounded-lg bg-surface" />
        ))}
      </div>
    );
  }

  if (reservations.length === 0) {
    return (
      <div className="grid min-h-64 place-items-center px-6 text-center">
        <div>
          <p className="font-semibold text-navy-900">
            Reservasi tidak ditemukan
          </p>
          <p className="mt-1 text-sm text-gray-500">
            Coba ubah kata pencarian atau filter yang dipilih.
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="hidden lg:flex lg:min-h-0 lg:flex-1 lg:flex-col [&>div]:min-h-0 [&>div]:flex-1">
        <Table className="min-w-[1120px] text-xs">
          <TableHeader className="bg-surface">
            <TableRow className="hover:bg-surface">
              {[
                "No.",
                "Project",
                "Cluster",
                "Blok",
                "Unit",
                "Pemesan",
                "Tanggal Reservasi",
                "Harga Unit",
                "Sales",
                "Status",
                "Aksi",
              ].map((heading) => (
                <TableHead
                  key={heading}
                  className="h-10 whitespace-nowrap px-3 text-[11px] font-semibold text-slate-700"
                >
                  {heading}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {reservations.map((reservation, index) => (
              <TableRow key={reservation.id} className={cn("cursor-pointer", isClosed(reservation) ? "unit-sold-pattern text-gray-500 hover:bg-transparent" : "bg-white hover:bg-surface")} onClick={() => onDetail(reservation)} onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); onDetail(reservation); } }} tabIndex={0} aria-label={`Lihat detail reservasi unit ${reservation.unit}`}>
                <TableCell className="px-3 py-2.5 text-gray-500">
                  {(page - 1) * pageSize + index + 1}
                </TableCell>
                <TableCell className="whitespace-nowrap px-3 py-2.5 font-medium text-slate-700">
                  {reservation.project}
                </TableCell>
                <TableCell className="whitespace-nowrap px-3 py-2.5">
                  {/* Tanpa cluster (mis. tower), tampilkan lokasi teratas agar nomor unit kembar bisa dibedakan. */}
                  {reservation.cluster || (reservation.hierarchy.length > 1 ? reservation.hierarchy[0].name : "")}
                </TableCell>
                <TableCell className="px-3 py-2.5">
                  {reservation.block}
                </TableCell>
                <TableCell className="px-3 py-2.5">
                  <Badge className="bg-brand-100 text-brand-700">
                    {reservation.unit}
                  </Badge>
                </TableCell>
                <TableCell className="whitespace-nowrap px-3 py-2.5 font-medium text-slate-700">
                  {reservation.customer}
                </TableCell>
                <TableCell className="whitespace-nowrap px-3 py-2.5 text-gray-500">
                  {formatReservationDate(reservation.reservationDate)}
                </TableCell>
                <TableCell className={cn("whitespace-nowrap px-3 py-2.5 font-semibold tabular-nums", isClosed(reservation) ? "text-gray-400 line-through" : "text-slate-700")}>
                  {currencyFormatter.format(reservation.price)}
                </TableCell>
                <TableCell className="px-3 py-2.5">
                  <SalesCell sales={reservation.sales} />
                </TableCell>
                <TableCell className="px-3 py-2.5">
                  <div className="flex flex-wrap items-center gap-1">
                    <StatusBadge status={reservation.status} />
                    {reservation.fromDeal && <DealBadge />}
                  </div>
                </TableCell>
                <TableCell className="px-3 py-2.5">
                  <RowActions reservation={reservation} onDetail={onDetail} onEdit={onEdit} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="grid gap-3 bg-surface p-3 lg:hidden">
        {reservations.map((reservation) => (
          <article
            key={reservation.id}
            className={cn("cursor-pointer rounded-xl p-4", isClosed(reservation) ? "unit-sold-pattern" : "bg-white")}
            onClick={() => onDetail(reservation)}
            onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); onDetail(reservation); } }}
            tabIndex={0}
            aria-label={`Lihat detail reservasi unit ${reservation.unit}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="bg-brand-100 text-brand-700">
                    {reservation.unit}
                  </Badge>
                  <StatusBadge status={reservation.status} />
                  {reservation.fromDeal && <DealBadge />}
                </div>
                <h2 className="mt-3 font-semibold text-navy-900">
                  {reservation.customer}
                </h2>
                <p className="mt-0.5 text-xs text-gray-500">
                  {reservation.project} · {reservation.cluster} · Blok{" "}
                  {reservation.block}
                </p>
              </div>
              <RowActions reservation={reservation} onDetail={onDetail} onEdit={onEdit} />
            </div>

            <div className="mt-4 grid gap-3 border-t border-gray-200 pt-3 text-xs sm:grid-cols-2">
              <div>
                <p className="text-gray-500">Tanggal Reservasi</p>
                <p className="mt-1 font-medium text-slate-700">
                  {formatReservationDate(reservation.reservationDate)}
                </p>
              </div>
              <div>
                <p className="text-gray-500">Harga Unit</p>
                <p className="mt-1 font-semibold tabular-nums text-slate-700">
                  {currencyFormatter.format(reservation.price)}
                </p>
              </div>
              <div className="sm:col-span-2">
                <p className="mb-1.5 text-gray-500">Sales</p>
                <SalesCell sales={reservation.sales} />
              </div>
            </div>
          </article>
        ))}
      </div>

      <TablePagination
        className="border-t border-gray-200 bg-white px-4 py-3"
        page={page}
        limit={pageSize}
        total={total}
        totalPages={totalPages}
        rowCount={reservations.length}
        noun="reservasi"
        onPageChange={onPageChange}
      />
    </>
  );
}
