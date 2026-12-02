"use client";

import { useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import {
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Ruler,
  Search,
  Trash2,
} from "lucide-react";
import { AppSidebar } from "@/components/Sidebar";
import { PageHeader } from "@/components/PageHeader";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  type AttributeDefinition,
  useAttributeDefinitions,
  useDeleteAttributeDefinition,
} from "@/hooks/use-attribute-definitions";
import { errorMessage } from "@/hooks/use-projects";
import { pageItems } from "@/lib/pagination";
import { cn } from "@/lib/utils";
import { AttributeDialog } from "./attribute-dialog";

const PAGE_SIZE = 10;
const ALL = "all";
const USED_SPECIFICATION_MESSAGE =
  "Spesifikasi ini tidak dapat dihapus karena masih digunakan oleh tipe unit. Nonaktifkan spesifikasi jika tidak ingin digunakan lagi.";

export default function SpecificationsPage() {
  const pathname = usePathname();
  const crmConfiguration = pathname === "/crm-configuration/unit-types";
  const { user } = useAuth();
  const canWrite = user?.role === "owner";
  const attributes = useAttributeDefinitions();
  const remove = useDeleteAttributeDefinition();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"active" | "inactive">();
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<{
    open: boolean;
    attribute?: AttributeDefinition;
  }>({ open: false });
  const [deleting, setDeleting] = useState<AttributeDefinition>();

  const rows = useMemo(() => {
    const search = query.trim().toLocaleLowerCase("id-ID");
    return (attributes.data ?? [])
      .filter((attribute) => attribute.source === "UNIT_TYPE")
      .filter(
        (attribute) =>
          !search || attribute.name.toLocaleLowerCase("id-ID").includes(search),
      )
      .filter(
        (attribute) =>
          status === undefined || attribute.isActive === (status === "active"),
      )
      .sort((a, b) => a.name.localeCompare(b.name, "id-ID"));
  }, [attributes.data, query, status]);
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * PAGE_SIZE;
  const visibleRows = rows.slice(start, start + PAGE_SIZE);
  const filtered = !!query.trim() || status !== undefined;

  const requestDelete = (attribute: AttributeDefinition) => {
    if (attribute.usageCount > 0) {
      toast.error(USED_SPECIFICATION_MESSAGE);
      return;
    }
    setDeleting(attribute);
  };

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <PageHeader
          title="Konfigurasi Spesifikasi Unit"
          breadcrumbs={
            crmConfiguration
              ? ["CRM Configuration", "Konfigurasi Spesifikasi Unit"]
              : ["Product Management", "Specifications & Media"]
          }
          actions={
            canWrite ? (
              <Button
                type="button"
                onClick={() => setDialog({ open: true })}
                className="bg-[#1980C0] text-white hover:bg-[#166ea6]"
              >
                <Plus className="size-4" />
                Tambah Spesifikasi
              </Button>
            ) : undefined
          }
        />
        <main className="space-y-4 p-4">
          <section className="rounded-xl border border-[#E4E4E7] bg-white p-4 sm:p-5">
            <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-[#1f1f1f]">
                  <Ruler className="size-4 text-[#1980C0]" />
                  Spesifikasi Tipe Unit
                </h2>
                <p className="mt-1 text-sm text-[#667085]">
                  Kelola field angka atau teks yang tersedia saat mengatur tipe
                  dan varian unit.
                </p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative sm:w-72">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-[#6b6b6b]" />
                  <Input
                    type="search"
                    value={query}
                    onChange={(event) => {
                      setQuery(event.target.value);
                      setPage(1);
                    }}
                    placeholder="Cari nama spesifikasi"
                    className="h-9 pl-8"
                  />
                </div>
                <Select
                  value={status ?? ALL}
                  onValueChange={(value) => {
                    setStatus(
                      value === ALL
                        ? undefined
                        : (value as "active" | "inactive"),
                    );
                    setPage(1);
                  }}
                >
                  <SelectTrigger
                    className="h-9 sm:w-40"
                    aria-label="Filter status"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>Semua status</SelectItem>
                    <SelectItem value="active">Aktif</SelectItem>
                    <SelectItem value="inactive">Nonaktif</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {attributes.isLoading ? (
              <Skeleton className="h-60 rounded-xl" />
            ) : attributes.isError ? (
              <div className="rounded-xl border border-dashed border-[#D64545]/40 py-12 text-center text-sm text-[#D64545]">
                {errorMessage(attributes.error, "Gagal memuat spesifikasi.")}
              </div>
            ) : visibleRows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E4E4E7] py-12 text-center text-sm text-[#6b6b6b]">
                {filtered
                  ? "Tidak ada spesifikasi yang cocok dengan filter."
                  : `Belum ada spesifikasi.${canWrite ? " Klik Tambah Spesifikasi untuk menambahkan." : ""}`}
              </div>
            ) : (
              <div
                className={cn(
                  "overflow-x-auto rounded-xl border border-[#E4E4E7]",
                  attributes.isFetching && "opacity-70",
                )}
              >
                <Table>
                  <TableHeader>
                    <TableRow className="bg-[#F8FAFC]">
                      <TableHead>Nama Spesifikasi</TableHead>
                      <TableHead className="w-28">Tipe Nilai</TableHead>
                      <TableHead className="w-28">Satuan</TableHead>
                      <TableHead className="w-28 text-center">Status</TableHead>
                      {canWrite && (
                        <TableHead className="w-24 text-center">Aksi</TableHead>
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visibleRows.map((attribute) => (
                      <TableRow key={attribute.id}>
                        <TableCell className="font-semibold text-[#1f1f1f]">
                          {attribute.name}
                        </TableCell>
                        <TableCell className="text-sm">
                          {attribute.dataType === "NUMBER" ? "Angka" : "Teks"}
                        </TableCell>
                        <TableCell className="text-sm text-[#475467]">
                          {attribute.unit || "-"}
                        </TableCell>
                        <TableCell className="text-center">
                          <span
                            className={cn(
                              "rounded-md px-2 py-1 text-xs font-medium",
                              attribute.isActive
                                ? "bg-[#E6F6EC] text-[#1E9E55]"
                                : "bg-[#F3F4F6] text-[#6b6b6b]",
                            )}
                          >
                            {attribute.isActive ? "Aktif" : "Nonaktif"}
                          </span>
                        </TableCell>
                        {canWrite && (
                          <TableCell>
                            <div className="flex justify-center gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Edit ${attribute.name}`}
                                onClick={() =>
                                  setDialog({ open: true, attribute })
                                }
                              >
                                <Pencil className="size-4" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Hapus ${attribute.name}`}
                                className="text-[#D64545] hover:text-[#D64545]"
                                onClick={() => requestDelete(attribute)}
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

            <div className="mt-4 flex flex-col gap-3 text-sm text-[#475467] sm:flex-row sm:items-center sm:justify-between">
              <p>
                Menampilkan {rows.length === 0 ? 0 : start + 1} -{" "}
                {start + visibleRows.length} dari {rows.length} spesifikasi
              </p>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  aria-label="Halaman sebelumnya"
                  disabled={currentPage === 1}
                  onClick={() => setPage(currentPage - 1)}
                >
                  <ChevronLeft className="size-3.5" />
                </Button>
                {pageItems(currentPage, totalPages).map((item, index) =>
                  item === "gap" ? (
                    <span key={`gap-${index}`} className="px-1 text-xs">
                      ...
                    </span>
                  ) : (
                    <Button
                      key={item}
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      aria-current={item === currentPage ? "page" : undefined}
                      onClick={() => setPage(item)}
                      className={cn(
                        item === currentPage &&
                          "border-[#1980C0] bg-[#1980C0] text-white hover:bg-[#166ea6] hover:text-white",
                      )}
                    >
                      {item}
                    </Button>
                  ),
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  aria-label="Halaman berikutnya"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage(currentPage + 1)}
                >
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>
            </div>
          </section>
        </main>
      </SidebarInset>

      {canWrite && (
        <AttributeDialog
          open={dialog.open}
          attribute={dialog.attribute}
          onOpenChange={(open) =>
            setDialog((current) => ({ ...current, open }))
          }
        />
      )}
      <ConfirmModal
        isOpen={!!deleting}
        onClose={() => setDeleting(undefined)}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.id, {
            onSuccess: () => {
              setDeleting(undefined);
              if (visibleRows.length === 1 && currentPage > 1) {
                setPage(currentPage - 1);
              }
            },
          })
        }
        title="Hapus spesifikasi?"
        description={
          deleting
            ? `"${deleting.name}" akan dihapus permanen dan tidak dapat dikembalikan.`
            : ""
        }
        loading={remove.isPending}
        cancelLabel="Batal"
        confirmLabel="Hapus"
      />
    </SidebarProvider>
  );
}
