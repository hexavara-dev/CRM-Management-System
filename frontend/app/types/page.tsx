"use client";

import { PageHeader } from "@/components/PageHeader";
import { AppSidebar } from "@/components/Sidebar";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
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
  type ProductTypeVariant,
  type ProjectTypeRow,
  useProjectTypes,
} from "@/hooks/use-project-types";
import { errorMessage } from "@/hooks/use-projects";
import {
  Barcode,
  Bath,
  BedDouble,
  Building2,
  Car,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileDown,
  FileSpreadsheet,
  FileText,
  House,
  Layers3,
  MoreVertical,
  Pencil,
  Search,
  Shapes,
} from "lucide-react";
import { type SpecCode, specRange } from "@/lib/unit-specs";
import { useMemo, useState } from "react";
import { pageItems } from "@/lib/pagination";
import { toast } from "sonner";
import { buildTypeExport } from "./export-rows";
import { TypeDialog } from "./type-dialog";
import type { CellInput } from "jspdf-autotable";

const PAGE_SIZE = 5;
const numberFormat = new Intl.NumberFormat("id-ID");

function Metric({
  label,
  value,
  icon: Icon,
  className,
  valueClassName,
}: {
  label: string;
  value: string | number;
  icon: typeof Barcode;
  className: string;
  valueClassName: string;
}) {
  return (
    <div
      className={`flex min-h-20 items-center gap-3 rounded-xl px-4 py-3 ${className}`}
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/80">
        <Icon className="size-6" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{label}</p>
        <p className={`text-2xl font-bold leading-8 ${valueClassName}`}>
          {value}
        </p>
      </div>
    </div>
  );
}

/** Satu baris tabel = satu variant (Type - Variant). */
type VariantRow = {
  key: string;
  label: string;
  type: ProjectTypeRow;
  variant: ProductTypeVariant;
};

const rupiah = (value: number) =>
  `Rp ${numberFormat.format(Math.round(value))}`;

function specifications(variant: ProductTypeVariant) {
  const range = (code: SpecCode) => specRange([variant], code);
  return [
    `LB ${range("building_area")} m²  |  LT ${range("surface_area")} m²`,
    `${range("bedroom")} Kamar Tidur`,
    `${range("bathroom")} Kamar Mandi`,
    `${range("carport")} Carport`,
  ];
}

export default function TypesPage() {
  const { user } = useAuth();
  const canWrite = user?.role === "owner";
  const { data, isLoading, isError, error } = useProjectTypes();
  const [projectFilter, setProjectFilter] = useState("all");
  const [variantFilter, setVariantFilter] = useState("all");
  const [dialogKey, setDialogKey] = useState(0);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ProjectTypeRow | null>(null);

  const variantRows = useMemo<VariantRow[]>(
    () =>
      (data?.rows ?? []).flatMap((type) =>
        type.typeVariants.map((variant, index) => ({
          key: `${type.id}-${variant.id ?? index}`,
          label: `${type.name} - ${variant.name}`,
          type,
          variant,
        })),
      ),
    [data?.rows],
  );

  const variantOptions = useMemo(
    () =>
      [
        ...new Set(
          variantRows
            .filter(
              (row) =>
                projectFilter === "all" || row.type.projectId === projectFilter,
            )
            .map((row) => row.label),
        ),
      ].sort((a, b) => a.localeCompare(b, "id-ID", { numeric: true })),
    [variantRows, projectFilter],
  );

  const filteredRows = useMemo(() => {
    const search = query.trim().toLocaleLowerCase("id-ID");
    return variantRows.filter((row) => {
      const matchesProject =
        projectFilter === "all" || row.type.projectId === projectFilter;
      const matchesVariant =
        variantFilter === "all" || row.label === variantFilter;
      const matchesSearch =
        !search ||
        `${row.type.projectName} ${row.label}`
          .toLocaleLowerCase("id-ID")
          .includes(search);
      return matchesProject && matchesVariant && matchesSearch;
    });
  }, [variantRows, projectFilter, query, variantFilter]);

  const averagePrice = variantRows.length
    ? variantRows.reduce(
        (sum, row) =>
          sum + (row.variant.currentPrice ?? row.variant.basePrice),
        0,
      ) / variantRows.length
    : 0;

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * PAGE_SIZE;
  const visibleRows = filteredRows.slice(start, start + PAGE_SIZE);

  // Kunci baru setiap dialog dibuka agar isian form selalu mulai dari data yang benar.
  const openEdit = (row: ProjectTypeRow) => {
    setEditing(row);
    setDialogKey((key) => key + 1);
    setDialogOpen(true);
  };

  const downloadBlob = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const exportExcel = async () => {
    try {
      const ExcelJS = await import("exceljs");
      const { columns, rows, merges } = buildTypeExport([...new Set(filteredRows.map((row) => row.type))]);
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet("Tipe Unit");
      sheet.views = [{ showGridLines: false }];
      sheet.addRow(columns);
      rows.forEach((row) => sheet.addRow(row));
      const cellBorder = {
        top: { style: "thin" as const, color: { argb: "FF000000" } },
        left: { style: "thin" as const, color: { argb: "FF000000" } },
        bottom: { style: "thin" as const, color: { argb: "FF000000" } },
        right: { style: "thin" as const, color: { argb: "FF000000" } },
      };
      for (const { column, start, end } of merges) {
        if (end > start)
          sheet.mergeCells(start + 2, column + 1, end + 2, column + 1);
      }
      // ExcelJS dapat mengubah style cell saat merge. Terapkan ulang ke seluruh
      // grid setelah merge agar border terlihat pada cell biasa maupun merged cell.
      for (let rowNumber = 1; rowNumber <= sheet.rowCount; rowNumber += 1) {
        for (
          let columnNumber = 1;
          columnNumber <= columns.length;
          columnNumber += 1
        ) {
          const cell = sheet.getCell(rowNumber, columnNumber);
          cell.border = cellBorder;
          cell.alignment = { vertical: "middle", wrapText: true };
        }
      }
      sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
      sheet.getRow(1).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF2D86B9" },
      };
      sheet.columns.forEach((column) => {
        column.width = 18;
      });
      const buffer = await workbook.xlsx.writeBuffer();
      downloadBlob(
        new Blob([new Uint8Array(buffer as ArrayBuffer)], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
        "tipe-unit.xlsx",
      );
      toast.success("Data tipe berhasil diekspor ke Excel.", {
        duration: 1000,
      });
    } catch {
      toast.error("Gagal mengekspor data tipe ke Excel.");
    }
  };

  const exportPdf = async () => {
    try {
      const [{ jsPDF }, { default: autoTable }] = await Promise.all([
        import("jspdf"),
        import("jspdf-autotable"),
      ]);
      const { columns, rows, merges } = buildTypeExport([...new Set(filteredRows.map((row) => row.type))]);
      const document = new jsPDF({ orientation: "landscape" });
      document.setFontSize(14);
      document.text("Daftar Tipe Unit", 14, 14);
      const pdfBody: CellInput[][] = rows.map((row, rowIndex) =>
        row.flatMap((content, column): CellInput[] => {
          const merge = merges.find(
            (item) =>
              item.column === column &&
              item.start <= rowIndex &&
              rowIndex <= item.end,
          );
          if (!merge) return [content];
          if (merge.start !== rowIndex) return [];
          return [
            {
              content,
              rowSpan: merge.end - merge.start + 1,
              styles: { valign: "middle" as const },
            },
          ];
        }),
      );
      autoTable(document, {
        head: [columns],
        body: pdfBody,
        startY: 20,
        theme: "grid",
        styles: {
          fontSize: 7,
          valign: "middle",
          lineColor: [0, 0, 0],
          lineWidth: 0.15,
        },
        headStyles: {
          fillColor: [45, 134, 185],
          textColor: 255,
          lineColor: [0, 0, 0],
          lineWidth: 0.15,
        },
      });
      document.save("tipe-unit.pdf");
      toast.success("Data tipe berhasil diekspor ke PDF.", {
        duration: 1000,
      });
    } catch {
      toast.error("Gagal mengekspor data tipe ke PDF.");
    }
  };

  const updateFilters = (callback: () => void) => {
    callback();
    setPage(1);
  };

  return (
    <SidebarProvider className="overflow-hidden lg:h-svh">
      <AppSidebar />
      <SidebarInset className="w-0 lg:min-h-0">
        <PageHeader
          title="Types"
          breadcrumbs={["Product Management", "Types"]}
        />
        <main className="space-y-4 p-4 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
          <div className="flex justify-end">
            <div className="flex items-center gap-2">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!filteredRows.length}
                    className="h-10 rounded-xl border-[#D0D5DD] px-4 text-sm"
                  >
                    <FileDown className="size-4" />
                    Ekspor
                    <ChevronDown className="size-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={exportPdf}>
                    <FileText className="size-4" />
                    Export PDF
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={exportExcel}>
                    <FileSpreadsheet className="size-4" />
                    Export Excel
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
          <p className="-mt-3 text-sm text-[#475467]">
            Kelola variant (tipe dan varian) unit di setiap product perumahan.
          </p>

          {isLoading ? (
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              {Array.from({ length: 4 }, (_, index) => (
                <Skeleton key={index} className="h-20 rounded-xl" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              <Metric
                label="Total Variant"
                value={numberFormat.format(variantRows.length)}
                icon={Shapes}
                className="bg-[#EAF4FF] text-[#0866FF]"
                valueClassName="text-[#101828]"
              />
              <Metric
                label="Total Product"
                value={data?.summary.totalProjects ?? 0}
                icon={Building2}
                className="bg-[#EAFBEF] text-[#12833B]"
                valueClassName="text-[#101828]"
              />
              <Metric
                label="Total Unit"
                value={numberFormat.format(data?.summary.totalUnits ?? 0)}
                icon={House}
                className="bg-[#FFF5E5] text-[#E56B00]"
                valueClassName="text-[#101828]"
              />
              <Metric
                label="Harga Rata-Rata"
                value={rupiah(averagePrice)}
                icon={Layers3}
                className="bg-[#F3EAFE] text-[#722ED1]"
                valueClassName="text-[#101828]"
              />
            </div>
          )}

          <section className="overflow-hidden rounded-xl border border-[#E4EAF2] bg-white lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
            <div className="grid gap-3 border-b border-[#E4EAF2] bg-[#FCFDFF] p-4 md:grid-cols-2 xl:grid-cols-[minmax(180px,1fr)_minmax(180px,1fr)_minmax(240px,1.6fr)]">
              <div className="space-y-1.5 text-xs font-semibold text-[#344054]">
                <span>Product</span>
                <SearchableSelect
                  value={projectFilter === "all" ? undefined : projectFilter}
                  onChange={(value) =>
                    updateFilters(() => {
                      setProjectFilter(value ?? "all");
                      setVariantFilter("all");
                    })
                  }
                  placeholder="Semua Product"
                  searchPlaceholder="Cari product..."
                  options={(data?.projects ?? []).map((project) => ({
                    value: project.id,
                    label: project.name,
                  }))}
                  loading={isLoading}
                  triggerClassName="h-10 bg-white text-sm font-normal text-foreground"
                />
              </div>
              <div className="space-y-1.5 text-xs font-semibold text-[#344054]">
                <span>Variant</span>
                <SearchableSelect
                  value={variantFilter === "all" ? undefined : variantFilter}
                  onChange={(value) =>
                    updateFilters(() => setVariantFilter(value ?? "all"))
                  }
                  placeholder="Semua Variant"
                  searchPlaceholder="Cari variant..."
                  options={variantOptions.map((label) => ({
                    value: label,
                    label,
                  }))}
                  triggerClassName="h-10 bg-white text-sm font-normal text-foreground"
                />
              </div>
              <div className="space-y-1.5 text-xs font-semibold text-[#344054]">
                <span>Pencarian</span>
                <span className="relative block">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#667085]" />
                  <Input
                    value={query}
                    onChange={(event) =>
                      updateFilters(() => setQuery(event.target.value))
                    }
                    placeholder="Cari nama product, type, atau variant..."
                    className="h-10 bg-white pl-9 text-sm font-normal md:text-sm"
                  />
                </span>
              </div>
            </div>

            {isLoading ? (
              <div className="space-y-2 p-4">
                {Array.from({ length: PAGE_SIZE }, (_, index) => (
                  <Skeleton key={index} className="h-14 w-full" />
                ))}
              </div>
            ) : isError ? (
              <div className="px-4 py-16 text-center text-sm text-[#D92D20]">
                {errorMessage(error, "Gagal memuat data tipe.")}
              </div>
            ) : (
              <div className="flex flex-col overflow-hidden lg:min-h-0 lg:flex-1 [&>div]:min-h-0 [&>div]:flex-1">
                <Table className="min-w-[1080px] text-sm">
                  <TableHeader>
                    <TableRow className="bg-[#F5F8FC] hover:bg-[#F5F8FC]">
                      {[
                        "No.",
                        "Product",
                        "Variant",
                        "Spesifikasi Utama",
                        "Harga Rata-Rata",
                        "Total Unit",
                        "Aksi",
                      ].map((heading) => (
                        <TableHead
                          key={heading}
                          className={`h-12 px-4 text-sm font-semibold text-[#1e3a8a] ${heading === "Total Unit" || heading === "Harga Rata-Rata" ? "text-center" : ""}`}
                        >
                          {heading}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visibleRows.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={7}
                          className="h-36 text-center text-sm text-[#667085]"
                        >
                          {filteredRows.length
                            ? "Tidak ada variant pada halaman ini."
                            : "Belum ada data variant yang cocok."}
                        </TableCell>
                      </TableRow>
                    ) : (
                      visibleRows.map((row, index) => (
                        <TableRow
                          key={row.key}
                          className="border-[#E9EEF5] hover:bg-[#FAFCFF]"
                        >
                          <TableCell className="px-4 py-3 text-[#667085]">
                            {start + index + 1}
                          </TableCell>
                          <TableCell className="px-4 py-3">
                            <div className="flex min-w-[145px] items-start gap-2">
                              <Building2 className="mt-0.5 size-5 shrink-0 text-[#0866FF]" />
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-[#101828]">
                                  {row.type.projectName}
                                </p>
                                <p
                                  className="max-w-56 truncate text-xs text-[#667085]"
                                  title={row.type.location || row.type.projectCode}
                                >
                                  {row.type.location || row.type.projectCode}
                                </p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-nowrap px-4 py-3 text-base font-bold text-[#101828]">
                            {row.label}
                          </TableCell>
                          <TableCell className="px-4 py-3">
                            <div className="space-y-1 whitespace-nowrap text-xs leading-4 text-[#344054]">
                              {specifications(row.variant).map(
                                (spec, specIndex) => {
                                  const SpecIcon =
                                    [House, BedDouble, Bath, Car][specIndex] ??
                                    Layers3;
                                  return (
                                    <p
                                      key={`${row.key}-${specIndex}`}
                                      className="flex items-center gap-1.5"
                                    >
                                      <SpecIcon className="size-3.5 shrink-0 text-[#475467]" />
                                      {spec}
                                    </p>
                                  );
                                },
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-nowrap px-4 py-3 text-center font-medium text-[#101828]">
                            {rupiah(
                              row.variant.currentPrice ?? row.variant.basePrice,
                            )}
                          </TableCell>
                          <TableCell className="px-4 py-3 text-center text-base font-bold text-[#101828]">
                            {numberFormat.format(row.variant.unitCount ?? 0)}
                          </TableCell>
                          <TableCell className="px-4 py-3">
                            {canWrite ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Edit ${row.label}`}
                                onClick={() => openEdit(row.type)}
                                className="text-[#344054] hover:text-[#0866FF]"
                              >
                                <Pencil className="size-4" />
                              </Button>
                            ) : (
                              <MoreVertical className="size-4 text-[#98A2B3]" />
                            )}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E4EAF2] px-4 py-3 text-sm text-[#475467]">
              <span>
                Menampilkan {filteredRows.length ? start + 1 : 0}–
                {Math.min(start + PAGE_SIZE, filteredRows.length)} dari{" "}
                {filteredRows.length} variant
              </span>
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
                {pageItems(currentPage, totalPages).map((number, gapIndex) =>
                  number === "gap" ? (
                    <span
                      key={`gap-${gapIndex}`}
                      className="px-1 text-xs text-muted-foreground"
                      aria-hidden="true"
                    >
                      …
                    </span>
                  ) : (
                    <Button
                      key={number}
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      aria-current={number === currentPage ? "page" : undefined}
                      onClick={() => setPage(number)}
                      className={
                        number === currentPage
                          ? "border-[#0866FF] bg-[#0866FF] text-white hover:bg-[#0757D5] hover:text-white"
                          : ""
                      }
                    >
                      {number}
                    </Button>
                  ),
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  aria-label="Halaman berikutnya"
                  disabled={currentPage === totalPages}
                  onClick={() => setPage(currentPage + 1)}
                >
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>
            </div>
          </section>
        </main>
      </SidebarInset>
      <TypeDialog
        key={dialogKey}
        open={dialogOpen}
        projects={data?.projects ?? []}
        initial={editing}
        onOpenChange={setDialogOpen}
      />
    </SidebarProvider>
  );
}
