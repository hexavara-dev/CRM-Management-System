"use client";

import { Database, ListChecks, Pencil, Plus, Search, Tags, Trash2, Truck, type LucideIcon } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { PageHeader } from "@/components/PageHeader";
import { getBreadcrumbTrail } from "@/components/PageHeading";
import { PageIntro } from "@/components/PageIntro";
import { AppSidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TablePagination } from "@/components/ui/table-pagination";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import {
  COST_CATEGORY_TYPE_LABEL,
  type CostCategory,
  type CostCategoryType,
  type CostItemDescription,
  type CostMasterKind,
  type CostMasterRow,
  type CostVendor,
  useCostMasterList,
  useCostMasterMutations,
} from "@/hooks/use-cost-master";
import { errorMessage } from "@/hooks/use-projects";
import { hasPermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { MasterDialog } from "./components/master-dialog";

const ALL = "all";
const TABS: Record<CostMasterKind, { title: string; icon: LucideIcon; search: string; empty: string }> = {
  categories: { title: "Kategori CBS", icon: Tags, search: "Cari nama atau deskripsi", empty: "Belum ada kategori CBS." },
  vendors: { title: "Vendor", icon: Truck, search: "Cari nama, contact person, telepon, atau email", empty: "Belum ada vendor." },
  "item-descriptions": { title: "Deskripsi Item Biaya", icon: ListChecks, search: "Cari deskripsi item", empty: "Belum ada deskripsi item biaya." },
};

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium", active ? "text-[#12833B]" : "text-[#667085]")}>
      <span aria-hidden="true" className={cn("size-2 rounded-full", active ? "bg-[#1E9E55]" : "bg-[#98A2B3]")} />
      {active ? "Aktif" : "Nonaktif"}
    </span>
  );
}

/** Kolom per jenis master. */
function columns(kind: CostMasterKind): { header: string; cell: (row: CostMasterRow<CostMasterKind>) => React.ReactNode }[] {
  if (kind === "categories") {
    return [
      { header: "Nama Kategori", cell: (row) => <span className="font-medium text-[#1f1f1f]">{(row as CostCategory).name}</span> },
      { header: "Tipe Biaya", cell: (row) => COST_CATEGORY_TYPE_LABEL[(row as CostCategory).costType] },
      { header: "Deskripsi", cell: (row) => (row as CostCategory).description || "-" },
    ];
  }
  if (kind === "vendors") {
    return [
      { header: "Nama Vendor", cell: (row) => <span className="font-medium text-[#1f1f1f]">{(row as CostVendor).name}</span> },
      { header: "Contact Person", cell: (row) => (row as CostVendor).contactPerson || "-" },
      { header: "Telepon", cell: (row) => (row as CostVendor).phone || "-" },
      { header: "Email", cell: (row) => (row as CostVendor).email || "-" },
    ];
  }
  return [{ header: "Deskripsi Item", cell: (row) => <span className="font-medium text-[#1f1f1f]">{(row as CostItemDescription).description}</span> }];
}

const nameOf = (row: CostMasterRow<CostMasterKind>) => ("name" in row ? row.name : row.description);

function MasterTab({ kind, canManage }: { kind: CostMasterKind; canManage: boolean }) {
  const tab = TABS[kind];
  const [query, setQuery] = useState("");
  const search = useDebouncedValue(query.trim(), 300);
  const [status, setStatus] = useState<boolean>();
  const [costType, setCostType] = useState<CostCategoryType>();
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [dialog, setDialog] = useState<{ row?: CostMasterRow<CostMasterKind> } | null>(null);
  const [deleting, setDeleting] = useState<CostMasterRow<CostMasterKind> | null>(null);
  const list = useCostMasterList(kind, {
    page,
    limit,
    ...(search ? { search } : {}),
    ...(status !== undefined ? { isActive: status } : {}),
    ...(kind === "categories" && costType ? { costType } : {}),
  });
  const { remove } = useCostMasterMutations(kind);
  const rows = list.data?.data ?? [];
  const cols = columns(kind);
  const filtered = Boolean(search || status !== undefined || costType);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative sm:w-80">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-[#6b6b6b]" />
            <Input
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              placeholder={tab.search}
              aria-label={tab.search}
              className="h-9 pl-8"
            />
          </div>
          {kind === "categories" && (
            <Select
              value={costType ?? ALL}
              onValueChange={(value) => {
                setCostType(value === ALL ? undefined : (value as CostCategoryType));
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 sm:w-44" aria-label="Filter tipe biaya">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Semua tipe biaya</SelectItem>
                {Object.entries(COST_CATEGORY_TYPE_LABEL).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Select
            value={status === undefined ? ALL : String(status)}
            onValueChange={(value) => {
              setStatus(value === ALL ? undefined : value === "true");
              setPage(1);
            }}
          >
            <SelectTrigger className="h-9 sm:w-40" aria-label="Filter status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Semua status</SelectItem>
              <SelectItem value="true">Aktif</SelectItem>
              <SelectItem value="false">Nonaktif</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {canManage && (
          <Button type="button" onClick={() => setDialog({})} className="bg-[#1980C0] text-white hover:bg-[#166ea6]">
            <Plus className="size-4" />
            Tambah {tab.title}
          </Button>
        )}
      </div>

      {list.isLoading ? (
        <Skeleton className="h-60 rounded-xl" />
      ) : list.isError ? (
        <div className="rounded-xl border border-dashed border-[#D64545]/40 py-12 text-center text-sm text-[#D64545]">
          {errorMessage(list.error, `Gagal memuat ${tab.title.toLowerCase()}.`)}{" "}
          <button type="button" className="cursor-pointer font-medium underline" onClick={() => list.refetch()}>
            Coba lagi
          </button>
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#E4E4E7] py-12 text-center text-sm text-[#6b6b6b]">
          {filtered ? "Tidak ada data yang cocok dengan filter." : `${tab.empty}${canManage ? ` Klik Tambah ${tab.title} untuk menambahkan.` : ""}`}
        </div>
      ) : (
        <div className={cn("overflow-x-auto rounded-xl border border-[#E4E4E7]", list.isFetching && "opacity-70")}>
          <Table className="min-w-[640px]">
            <TableHeader>
              <TableRow className="bg-[#F8FAFC]">
                {cols.map((column) => (
                  <TableHead key={column.header}>{column.header}</TableHead>
                ))}
                <TableHead>Status</TableHead>
                {canManage && <TableHead className="text-right">Aksi</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id}>
                  {cols.map((column) => (
                    <TableCell key={column.header} className="max-w-xs break-words">
                      {column.cell(row)}
                    </TableCell>
                  ))}
                  <TableCell>
                    <StatusBadge active={row.isActive} />
                  </TableCell>
                  {canManage && (
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button type="button" variant="ghost" size="icon-sm" aria-label={`Ubah ${nameOf(row)}`} onClick={() => setDialog({ row })}>
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Hapus ${nameOf(row)}`}
                          className="text-[#D64545] hover:text-[#D64545]"
                          onClick={() => setDeleting(row)}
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

      {dialog && <MasterDialog kind={kind} row={dialog.row} onClose={() => setDialog(null)} />}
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
        title={`Hapus ${tab.title}`}
        description={`Hapus "${deleting ? nameOf(deleting) : ""}"? Tindakan ini tidak bisa dibatalkan. Untuk menyembunyikan tanpa menghapus, ubah statusnya menjadi Nonaktif.`}
        confirmLabel="Hapus"
        loading={remove.isPending}
      />
    </div>
  );
}

/** Master data Cost Management: kategori CBS, vendor, dan deskripsi item biaya. */
export default function CostMasterPage() {
  const trail = getBreadcrumbTrail(usePathname());
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const canView = hasPermission(user, "cost.master.view");
  const canManage = hasPermission(user, "cost.master.manage");
  const [kind, setKind] = useState<CostMasterKind>("categories");

  useEffect(() => {
    if (!isLoading && user && !canView) router.replace("/cost");
  }, [canView, isLoading, router, user]);

  if (!canView) return null;
  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <PageHeader title={trail.at(-1) ?? "Master Data"} breadcrumbs={trail} />
        <div className="space-y-4 p-4">
          <PageIntro
            icon={Database}
            title="Master Data"
            description="Kategori CBS, vendor, dan deskripsi item biaya yang dipakai untuk perencanaan dan pencatatan biaya proyek konstruksi."
          />
          <section className="space-y-4 rounded-xl border border-[#E4E4E7] bg-white p-4 sm:p-5">
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Jenis master data">
              {(Object.keys(TABS) as CostMasterKind[]).map((key) => {
                const { title, icon: Icon } = TABS[key];
                const active = key === kind;
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setKind(key)}
                    className={cn(
                      "flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold transition-colors",
                      active ? "border-[#1980C0] bg-white text-[#1980C0]" : "border-transparent bg-[#F3F4F6] text-[#1f1f1f] hover:bg-[#E9E8EC]",
                    )}
                  >
                    <Icon className="size-4" />
                    {title}
                  </button>
                );
              })}
            </div>
            {/* key: filter dan halaman setiap tab mulai dari awal saat berpindah tab. */}
            <MasterTab key={kind} kind={kind} canManage={canManage} />
          </section>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
