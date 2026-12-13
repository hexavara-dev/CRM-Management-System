"use client";

import { TablePagination } from "@/components/ui/table-pagination";
import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  LoaderCircle,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react";
import { AppSidebar } from "@/components/Sidebar";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { errorMessage, useProjects } from "@/hooks/use-projects";
import { cn } from "@/lib/utils";
import { ProjectCard } from "./project-card";

const FILTERS = ["All", "Active", "Inactive"] as const;
const PAGE_SIZE = 9;

/** Kartu ringkasan: label di kiri, angka besar di kanan (mockup). */
function SummaryCard({ label, value, color }: { label: string; value: React.ReactNode; color: string }) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-[#E4E4E7] bg-white px-4 py-3.5">
      <p className={cn("truncate text-sm font-medium", color)}>{label}</p>
      <p className="text-3xl font-semibold leading-none text-[#101828]">{value}</p>
    </div>
  );
}

export default function ProjectsPage() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const search = useDebouncedValue(query.trim());

  const { data, isError, error, refetch, isFetching } = useProjects({
    page,
    limit: PAGE_SIZE,
    search,
    ...(filter === "All" ? {} : { isActive: filter === "Active" }),
  });

  const projects = data?.data ?? [];
  const total = data?.meta.total ?? 0;
  const totalPages = Math.max(1, data?.meta.totalPages ?? 1);

  return (
    <SidebarProvider className="overflow-hidden lg:h-svh">
      <AppSidebar />
      <SidebarInset className="w-0 lg:min-h-0">
        <PageHeader
          title="Products"
          breadcrumbs={["Product Management", "Products"]}
          actions={
            <Button
              asChild
              size="action"
            >
              <Link href="/projects/create">
                <Plus className="size-4" />
                Add Product
              </Link>
            </Button>
          }
        />
        <div className="space-y-4 p-4 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
          <div className="grid gap-3 sm:grid-cols-3">
            <SummaryCard
              label="Total Product"
              value={data?.summary.total ?? "—"}
              color="text-[#1E9E55]"
            />
            <SummaryCard
              label="Active"
              value={data?.summary.active ?? "—"}
              color="text-[#1E9E55]"
            />
            <SummaryCard
              label="In Active"
              value={data?.summary.inactive ?? "—"}
              color="text-[#D64545]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {FILTERS.map((f) => (
                <Button
                  key={f}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setFilter(f);
                    setPage(1);
                  }}
                  className={cn(
                    "h-10 rounded-xl px-5 text-sm",
                    filter === f &&
                      "border-[#1980C0] bg-[#E5F1FA] text-[#1980C0]",
                  )}
                >
                  {f}
                </Button>
              ))}
            </div>
            <div className="relative w-full sm:w-auto">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#6b6b6b]" />
              <Input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search"
                className="h-10 w-full rounded-xl pl-9 text-sm sm:w-72 md:text-sm"
              />
            </div>
          </div>

          {isError ? (
            <div className="rounded-xl border border-[#FECACA] bg-[#FFF7F7] px-6 py-12 text-center">
              <div className="mx-auto flex max-w-md flex-col items-center gap-3">
                <span className="grid size-10 place-items-center rounded-full bg-[#FEE2E2] text-[#D64545]">
                  <AlertCircle className="size-5" />
                </span>
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold text-[#991B1B]">
                    Daftar product belum dapat dimuat
                  </h2>
                  <p className="text-xs leading-5 text-[#7F1D1D]">
                    {errorMessage(
                      error,
                      "Terjadi masalah saat memuat data product.",
                    )}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => refetch()}
                  disabled={isFetching}
                  className="mt-1 border-[#D64545] text-[#991B1B] hover:bg-[#FEE2E2] hover:text-[#991B1B]"
                >
                  <RefreshCw
                    className={cn("size-3.5", isFetching && "animate-spin")}
                  />
                  {isFetching ? "Mencoba..." : "Coba lagi"}
                </Button>
              </div>
            </div>
          ) : !data ? (
            <div role="status" className="grid min-h-[50vh] place-items-center content-center gap-3 text-sm text-[#475467]">
              <LoaderCircle className="size-10 animate-spin text-[#1980C0]" />
              Memuat daftar product...
            </div>
          ) : projects.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E4E4E7] py-16 text-center text-sm text-[#6b6b6b]">
              {data.summary.total === 0
                ? "Belum ada product. Klik Add Product untuk membuat product pertama."
                : "Tidak ada product yang cocok dengan pencarian atau filter."}
            </div>
          ) : (
            <div className="scrollbar-styled grid gap-5 sm:grid-cols-2 lg:min-h-0 lg:flex-1 lg:grid-cols-3 lg:content-start lg:overflow-y-auto lg:p-1">
              {projects.map((p) => (
                <ProjectCard key={p.id} project={p} />
              ))}
            </div>
          )}

          {data && !isError && total > 0 && (
            <TablePagination
              page={page}
              limit={PAGE_SIZE}
              total={total}
              totalPages={totalPages}
              rowCount={projects.length}
              noun="project"
              onPageChange={setPage}
            />
          )}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
