"use client";

import {
  type ColumnDef,
  type ColumnFiltersState,
  type SortingState,
  type VisibilityState,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import * as React from "react";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { Pagination } from "@/types/api";
import { Settings2 } from "lucide-react";
import { TablePagination } from "@/components/ui/table-pagination";

type ServerPaginationOptions = {
  meta: Pagination;
  page: number;
  limit: number;
  onPageChange: (page: number) => void;
  onLimitChange: (limit: number) => void;
  isLoading?: boolean;
};

interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  searchKey?: string;
  isLoading?: boolean;
  errorMessage?: string;
  serverPagination?: ServerPaginationOptions;
  showColumnSelector?: boolean;
  tableHeaderClassName?: string;
  className?: string;
  tableContainerClassName?: string;
  compact?: boolean;
  useColumnSizing?: boolean;
  fillAvailableWidth?: boolean;
}

export function DataTable<TData, TValue>({
  columns,
  data,
  searchKey,
  isLoading,
  errorMessage,
  serverPagination,
  showColumnSelector = true,
  tableHeaderClassName,
  className,
  tableContainerClassName,
  compact = false,
  useColumnSizing = false,
  fillAvailableWidth = false,
}: DataTableProps<TData, TValue>) {
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>(
    [],
  );
  const [columnVisibility, setColumnVisibility] =
    React.useState<VisibilityState>({});
  const [rowSelection, setRowSelection] = React.useState({});
  const useServerPagination = Boolean(serverPagination?.meta);

  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    manualPagination: useServerPagination,
    onSortingChange: setSorting,
    getSortedRowModel: getSortedRowModel(),
    onColumnFiltersChange: setColumnFilters,
    getFilteredRowModel: getFilteredRowModel(),
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    state: {
      sorting,
      columnFilters,
      columnVisibility,
      rowSelection,
    },
  });

  return (
    <div className={cn("space-y-4", className)}>
      {(searchKey || showColumnSelector) && (
        <div className="flex items-center justify-between">
          <div className="flex flex-1 items-center space-x-2">
            {searchKey && (
              <Input
                placeholder={`Filter ${searchKey}...`}
                value={
                  (table.getColumn(searchKey)?.getFilterValue() as string) ?? ""
                }
                onChange={(event) =>
                  table.getColumn(searchKey)?.setFilterValue(event.target.value)
                }
                className="h-9 w-37.5 lg:w-62.5"
              />
            )}
          </div>
          {showColumnSelector && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="ml-auto flex h-9">
                <Settings2 className="mr-2 h-4 w-4" />
                Columns
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-37.5">
              {table
                .getAllColumns()
                .filter(
                  (column) =>
                    typeof column.accessorFn !== "undefined" &&
                    column.getCanHide(),
                )
                .map((column) => {
                  return (
                    <DropdownMenuCheckboxItem
                      key={column.id}
                      className="capitalize"
                      checked={column.getIsVisible()}
                      onCheckedChange={(value) =>
                        column.toggleVisibility(!!value)
                      }
                    >
                      {column.id}
                    </DropdownMenuCheckboxItem>
                  );
                })}
            </DropdownMenuContent>
          </DropdownMenu>
          )}
        </div>
      )}
      {/* Scroller tabel mengisi kotak agar scrollbar horizontal selalu tepat di atas pagination. */}
      <div className={cn("flex flex-col overflow-hidden rounded-lg border border-[#E4E7EC] bg-white [&>div]:min-h-0 [&>div]:flex-1", tableContainerClassName)}>
        <Table className={useColumnSizing ? "table-fixed" : undefined} style={useColumnSizing ? (fillAvailableWidth ? { width: "100%", minWidth: table.getTotalSize() } : { width: table.getTotalSize() }) : undefined}>
          <TableHeader className={tableHeaderClassName}>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  return (
                    <TableHead key={header.id} className={compact ? "py-2 text-xs" : undefined} style={useColumnSizing ? { width: header.getSize() } : undefined}>
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={`loading-${i}`}>
                  {columns.map((_, j) => (
                    <TableCell key={`loading-cell-${j}`} className={compact ? "py-2" : undefined}>
                      <Skeleton className="h-6 w-full" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : errorMessage ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="h-24 text-center text-destructive"
                >
                  {errorMessage}
                </TableCell>
              </TableRow>
            ) : table.getRowModel().rows?.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow
                  key={row.id}
                  data-state={row.getIsSelected() && "selected"}
                >
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id} className={compact ? "py-2 text-xs" : undefined} style={useColumnSizing ? { width: cell.column.getSize() } : undefined}>
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext(),
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="h-24 text-center"
                >
                  Tidak ada data.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {useServerPagination && serverPagination ? (
        <TablePagination
          page={serverPagination.page}
          limit={serverPagination.limit}
          total={serverPagination.meta.total}
          totalPages={serverPagination.meta.totalPages}
          rowCount={data.length}
          disabled={Boolean(serverPagination.isLoading)}
          onPageChange={serverPagination.onPageChange}
          onLimitChange={serverPagination.onLimitChange}
        />
      ) : (
        <TablePagination
          page={table.getState().pagination.pageIndex + 1}
          limit={table.getState().pagination.pageSize}
          total={table.getFilteredRowModel().rows.length}
          totalPages={table.getPageCount()}
          rowCount={table.getRowModel().rows.length}
          onPageChange={(page) => table.setPageIndex(page - 1)}
          onLimitChange={(limit) => table.setPageSize(limit)}
        />
      )}
    </div>
  );
}
