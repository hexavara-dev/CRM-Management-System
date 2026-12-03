"use client";

import {
  BriefcaseBusiness,
  ChevronDown,
  ChevronUp,
  MapPin,
  Presentation,
} from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";

import { AppSidebar } from "@/components/Sidebar";
import { AvailabilityEmptyState } from "@/components/availability/availability-empty-state";
import { AvailabilityIntegrityWarning } from "@/components/availability/availability-integrity-warning";
import { AvailabilityState } from "@/components/availability/availability-state";
import { AvailabilityUnitBrowser } from "@/components/availability/detail/availability-unit-browser";
import { PresentationDialog } from "@/components/availability/detail/presentation-dialog";
import { ProjectAvailabilityOverview } from "@/components/availability/detail/project-overview";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/PageHeader";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { useProjectAvailability } from "@/hooks/use-availability";
import { errorMessage } from "@/hooks/use-projects";

export default function AvailabilityDetailPage() {
  const params = useParams<{ availabilityId: string }>();
  const [summaryExpanded, setSummaryExpanded] = useState(true);
  const [presentationOpen, setPresentationOpen] = useState(false);
  const availability = useProjectAvailability(params.availabilityId);
  const project = availability.data?.project;

  return (
    <SidebarProvider className="overflow-hidden bg-[#F8FAFC]">
      <AppSidebar />
      <SidebarInset className="min-w-0 bg-[#F8FAFC]">
        <PageHeader
          title={project?.name ?? "Project Availability"}
          breadcrumbs={[
            { label: "Availability & Reservation", href: "/availability" },
            { label: "Project Availability", href: "/availability" },
            project?.name ?? "Detail Project",
          ]}
        />

        <main className="space-y-4 p-4 md:p-6">
          {availability.isLoading ? (
            <AvailabilityState loading message="Memuat detail proyek..." />
          ) : availability.isError ? (
            <AvailabilityState
              message={errorMessage(
                availability.error,
                "Gagal memuat detail proyek.",
              )}
            />
          ) : availability.data && project ? (
            <>
              <section className="rounded-xl border border-[#DCE8F3] bg-white p-4 shadow-[0_1px_3px_rgba(16,24,40,0.05)] sm:p-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                    <h1 className="text-xl font-bold tracking-[-0.02em] text-[#172B4D]">
                      {project.name}
                    </h1>
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                        project.available > 0
                          ? "bg-[#E6F7EA] text-[#14823A]"
                          : "bg-[#F2F4F7] text-[#667085]"
                      }`}
                    >
                      <span className="mr-1 inline-block size-1.5 rounded-full bg-current align-[1px]" />
                      {project.available > 0 ? "Tersedia" : "Tidak tersedia"}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setPresentationOpen(true)}
                    className="h-9 shrink-0 gap-2 border-[#0878D1] bg-transparent px-3 text-xs font-semibold text-[#0878D1] shadow-none hover:bg-[#EEF7FF] hover:text-[#0878D1]"
                  >
                    <Presentation className="size-4" />
                    Presentasi
                  </Button>
                </div>
                <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#475467]">
                  <MapPin className="size-3.5 shrink-0 text-[#557391]" />
                  <span>{project.location || "Lokasi belum diatur"}</span>
                  {project.companyName && (
                    <>
                      <span aria-hidden className="h-4 border-l border-[#98A2B3]" />
                      <span className="inline-flex items-center gap-1.5">
                        <BriefcaseBusiness className="size-3.5 shrink-0 text-[#557391]" />
                        <span>{project.companyName}</span>
                      </span>
                    </>
                  )}
                </p>

                {summaryExpanded && (
                  <div className="mt-4">
                    <ProjectAvailabilityOverview project={project} />
                  </div>
                )}

                <div className="mt-3 flex justify-center border-t border-[#EDF2F7] pt-3">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setSummaryExpanded((value) => !value)}
                    className="h-7 gap-1 text-xs text-[#1980C0] hover:bg-[#EEF7FF] hover:text-[#1980C0]"
                    aria-label={
                      summaryExpanded
                        ? "Sembunyikan ringkasan proyek"
                        : "Tampilkan ringkasan proyek"
                    }
                  >
                    {summaryExpanded ? (
                      <ChevronUp className="size-4" />
                    ) : (
                      <ChevronDown className="size-4" />
                    )}
                    {summaryExpanded
                      ? "Sembunyikan ringkasan"
                      : "Tampilkan ringkasan"}
                  </Button>
                </div>
              </section>

              <PresentationDialog
                open={presentationOpen}
                onOpenChange={setPresentationOpen}
                projectName={project.name}
                presentation={project.presentation}
              />

              <AvailabilityIntegrityWarning
                integrity={availability.data.integrity}
              />

              {availability.data.allUnits.length > 0 &&
              availability.data.root ? (
                <AvailabilityUnitBrowser
                  availabilityId={project.code}
                  rootCode={availability.data.root.code}
                  groups={availability.data.groups}
                  hierarchyGroups={availability.data.hierarchyGroups}
                  units={availability.data.allUnits}
                  siteplanImage={project.siteplanImage}
                />
              ) : (
                <AvailabilityEmptyState
                  title="Belum ada unit"
                  description={`Proyek ${project.name} belum memiliki unit yang dapat ditampilkan. Tambahkan unit melalui pengaturan proyek.`}
                />
              )}
            </>
          ) : (
            <AvailabilityEmptyState
              title="Proyek tidak ditemukan"
              description="Proyek yang Anda buka tidak tersedia atau Anda tidak memiliki akses. Kembali ke daftar Availability untuk memilih proyek lain."
            />
          )}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
