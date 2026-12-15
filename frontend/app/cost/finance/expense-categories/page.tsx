"use client";

import { MoreVertical, Pencil, Plus, Power, Search, SlidersHorizontal, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { PageHeader } from "@/components/PageHeader";
import { AppSidebar } from "@/components/Sidebar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TablePagination } from "@/components/ui/table-pagination";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { type FinanceExpenseCategory, useFinanceExpenseCategoryList, useFinanceExpenseCategoryMutations } from "@/hooks/use-finance-expense-categories";
import { errorMessage } from "@/hooks/use-projects";
import { hasPermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { CategoryDialog } from "./components/category-dialog";

const ALL = "all";
const TITLE = "Master Kategori Pengeluaran";

/** Master kategori pengeluaran (Finance). */
export default function FinanceExpenseCategoriesPage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const canView = hasPermission(user, "cost.finance.view");
  const canManage = hasPermission(user, "cost.finance.manage");
  const [query, setQuery] = useState("");
  const search = useDebouncedValue(query.trim(), 300);
  const [status, setStatus] = useState<boolean | undefined>();
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [editing, setEditing] = useState<FinanceExpenseCategory | null | undefined>();
  const [deleting, setDeleting] = useState<FinanceExpenseCategory | null>(null);
  const list = useFinanceExpenseCategoryList({ page, limit, ...(search ? { search } : {}), ...(status !== undefined ? { isActive: status } : {}) });
  const { toggle, remove } = useFinanceExpenseCategoryMutations();

  useEffect(() => {
    if (!isLoading && user && !canView) router.replace("/cost");
  }, [canView, isLoading, router, user]);

  if (!canView) return null;
  const rows = list.data?.data ?? [];
  const columns = canManage ? 5 : 4;

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <PageHeader title={TITLE} breadcrumbs={["Finance", TITLE]} />
        <div className="p-4">
          <section className="space-y-4 rounded-xl border border-neutral-border bg-white p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <div className="relative w-full sm:w-80">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-subtle" />
                  <Input
                    value={query}
                    onChange={(event) => {
                      setQuery(event.target.value);
                      setPage(1);
                    }}
                    placeholder="Search"
                    aria-label="Cari kode, nama, atau deskripsi"
                    className="pl-9"
                  />
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="outline" size="icon" className="relative size-9 shrink-0" aria-label="Filter status">
                      <SlidersHorizontal className="size-4" />
                      {status !== undefined && <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-primary" aria-hidden="true" />}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-48">
                    <DropdownMenuLabel>Status</DropdownMenuLabel>
                    <DropdownMenuRadioGroup
                      value={status === undefined ? ALL : String(status)}
                      onValueChange={(value) => {
                        setStatus(value === ALL ? undefined : value === "true");
                        setPage(1);
                      }}
                    >
                      <DropdownMenuRadioItem value={ALL}>Semua status</DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="true">Aktif</DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="false">Non Aktif</DropdownMenuRadioItem>
                    </DropdownMenuRadioGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              {canManage && (
                <Button type="button" size="action" className="shrink-0" onClick={() => setEditing(null)}>
                  <Plus className="size-4" />
                  Tambah Kategori
                </Button>
              )}
            </div>

            <div className="overflow-x-auto rounded-xl border border-neutral-border">
              <Table className="min-w-[720px]">
                <TableHeader>
                  <TableRow className="bg-neutral-surface">
                    <TableHead className="w-1/5">Kode</TableHead>
                    <TableHead className="w-1/4">Nama Kategori</TableHead>
                    <TableHead>Deskripsi</TableHead>
                    <TableHead className="w-32">Status</TableHead>
                    {canManage && <TableHead className="w-20 border-l border-neutral-border text-center">Action</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {list.isLoading ? (
                    Array.from({ length: 3 }, (_, index) => (
                      <TableRow key={index}>
                        <TableCell colSpan={columns}>
                          <Skeleton className="h-6 w-full" />
                        </TableCell>
                      </TableRow>
                    ))
                  ) : list.isError ? (
                    <TableRow>
                      <TableCell colSpan={columns} className="py-12 text-center text-sm text-ink-muted">
                        {errorMessage(list.error, "Gagal memuat kategori.")}
                        <button type="button" className="ml-1 cursor-pointer font-medium text-danger underline" onClick={() => list.refetch()}>
                          Coba lagi
                        </button>
                      </TableCell>
                    </TableRow>
                  ) : rows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={columns} className="py-12 text-center text-sm text-ink-muted">
                        {search || status !== undefined ? "Tidak ada kategori yang cocok." : "Belum ada kategori pengeluaran."}
                      </TableCell>
                    </TableRow>
                  ) : (
                    rows.map((row) => (
                      <TableRow key={row.id} className={cn(!row.isActive && "text-ink-muted")}>
                        <TableCell className="tabular-nums">{row.code}</TableCell>
                        <TableCell className="font-medium text-ink">{row.name}</TableCell>
                        <TableCell className="max-w-md truncate" title={row.description ?? undefined}>
                          {row.description || "-"}
                        </TableCell>
                        <TableCell>
                          <Badge variant={row.isActive ? "success" : "neutral"} className={cn("border", row.isActive ? "border-success" : "border-neutral-border")}>
                            {row.isActive ? "Aktif" : "Non Aktif"}
                          </Badge>
                        </TableCell>
                        {canManage && (
                          <TableCell className="border-l border-neutral-border text-center">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button type="button" variant="outline" size="icon-sm" aria-label={`Aksi ${row.name}`}>
                                  <MoreVertical className="size-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-44">
                                <DropdownMenuItem disabled={toggle.isPending} onSelect={() => toggle.mutate({ id: row.id, isActive: !row.isActive })}>
                                  <Power className="size-4" />
                                  {row.isActive ? "Non Aktifkan" : "Aktifkan"}
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onSelect={() => setEditing(row)}>
                                  <Pencil className="size-4" />
                                  Edit
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(row)}>
                                  <Trash2 className="size-4" />
                                  Delete
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        )}
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            {list.data && list.data.meta.total > 0 && (
              <TablePagination
                page={page}
                limit={limit}
                total={list.data.meta.total}
                totalPages={list.data.meta.totalPages}
                rowCount={rows.length}
                onPageChange={setPage}
                onLimitChange={(value) => {
                  setLimit(value);
                  setPage(1);
                }}
              />
            )}
          </section>
        </div>

        {editing !== undefined && <CategoryDialog category={editing} onClose={() => setEditing(undefined)} />}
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
          title="Hapus Kategori"
          description={deleting ? `Hapus kategori ${deleting.code} "${deleting.name}"? Tindakan ini tidak dapat dibatalkan.` : ""}
          confirmLabel="Delete"
          loading={remove.isPending}
          variant="split"
        />
      </SidebarInset>
    </SidebarProvider>
  );
}
