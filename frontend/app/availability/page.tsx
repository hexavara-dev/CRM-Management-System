"use client";

import { Search, SearchX } from "lucide-react";
import { useMemo, useState } from "react";

import { PageHeader } from "@/components/PageHeader";
import { AppSidebar } from "@/components/Sidebar";
import { AvailabilityEmptyState } from "@/components/availability/availability-empty-state";
import { ProjectAvailabilityCard } from "@/components/availability/project-availability-card";
import { SimplePagination } from "@/components/availability/simple-pagination";
import { AvailabilityState } from "@/components/availability/availability-state";
import { Input } from "@/components/ui/input";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { useAvailabilityOverview } from "@/hooks/use-availability";
import { errorMessage } from "@/hooks/use-projects";

const PAGE_SIZE = 6;

export default function AvailabilityPage() {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const availability = useAvailabilityOverview(undefined);
  const projects = availability.data?.projects ?? [];
  const normalizedQuery = query.trim().toLowerCase();

  const filteredProjects = useMemo(() => {
    if (!normalizedQuery) return projects;
    return projects.filter((project) =>
      [project.name, project.code, project.location].some((value) =>
        value.toLowerCase().includes(normalizedQuery),
      ),
    );
  }, [normalizedQuery, projects]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredProjects.length / PAGE_SIZE),
  );
  const currentPage = Math.min(page, totalPages);
  const firstProject = (currentPage - 1) * PAGE_SIZE;
  const pagedProjects = filteredProjects.slice(
    firstProject,
    firstProject + PAGE_SIZE,
  );
  const firstNumber = filteredProjects.length ? firstProject + 1 : 0;
  const lastNumber = Math.min(
    firstProject + PAGE_SIZE,
    filteredProjects.length,
  );

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="min-w-0 bg-[#F8FAFC]">
        <PageHeader
          title="Project Availability"
          breadcrumbs={["Availability & Reservation", "Project Availability"]}
        />

        <main className="space-y-5 p-4 md:p-6">
          <section className="space-y-1">
            <h1 className="text-xl font-bold tracking-[-0.02em] text-[#102A5C]">
              Project Availability
            </h1>
            <p className="text-sm text-[#475467]">
              Jelajahi dan pilih produk untuk melihat detail unit dan
              ketersediaannya.
            </p>
          </section>

          {availability.isLoading ? (
            <AvailabilityState loading message="Memuat data availability..." />
          ) : availability.isError ? (
            <AvailabilityState
              message={errorMessage(
                availability.error,
                "Gagal memuat data availability.",
              )}
            />
          ) : projects.length === 0 ? (
            <AvailabilityEmptyState
              title="Belum ada produk aktif"
              description="Produk aktif akan muncul di sini setelah memiliki konfigurasi proyek."
            />
          ) : (
            <section className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-[#475467]">
                  {filteredProjects.length
                    ? `Menampilkan ${firstNumber}-${lastNumber} dari ${filteredProjects.length} proyek`
                    : "Tidak ada proyek yang ditemukan"}
                </p>
                <div className="relative w-full sm:w-80">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#667085]" />
                  <Input
                    type="search"
                    value={query}
                    onChange={(event) => {
                      setQuery(event.target.value);
                      setPage(1);
                    }}
                    placeholder="Cari nama proyek, kode, atau lokasi..."
                    aria-label="Cari proyek availability"
                    className="h-10 rounded-xl border-[#D7E1EC] bg-white pl-9 text-sm shadow-xs"
                  />
                </div>
              </div>

              {pagedProjects.length > 0 ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {pagedProjects.map((project) => (
                    <ProjectAvailabilityCard
                      key={project.id}
                      project={project}
                    />
                  ))}
                </div>
              ) : (
                <AvailabilityEmptyState
                  compact
                  icon={<SearchX className="size-5" />}
                  title="Proyek tidak ditemukan"
                  description={`Tidak ada proyek yang cocok dengan pencarian “${query.trim()}”. Coba nama, kode, atau lokasi lain.`}
                />
              )}

              {filteredProjects.length > 0 && (
                <SimplePagination
                  page={currentPage}
                  pageSize={PAGE_SIZE}
                  total={filteredProjects.length}
                  itemLabel="proyek"
                  onPageChange={setPage}
                />
              )}
            </section>
          )}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
