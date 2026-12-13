"use client";

import { TablePagination } from "@/components/ui/table-pagination";

/** Pagination daftar yang dipaginasi di client; tampilannya sama dengan TablePagination. */
export function SimplePagination({
  page,
  pageSize,
  total,
  itemLabel,
  onPageChange,
  pageSizes,
  onPageSizeChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  itemLabel: string;
  onPageChange: (page: number) => void;
  pageSizes?: number[];
  onPageSizeChange?: (pageSize: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const rowCount = Math.max(0, Math.min(pageSize, total - (page - 1) * pageSize));
  return (
    <TablePagination
      className="mt-4"
      page={page}
      limit={pageSize}
      total={total}
      totalPages={totalPages}
      rowCount={rowCount}
      noun={itemLabel}
      pageSizes={pageSizes}
      onPageChange={onPageChange}
      onLimitChange={onPageSizeChange}
    />
  );
}
