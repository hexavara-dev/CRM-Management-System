"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";

import { CreateReservationDialog } from "@/app/reservation/create-reservation-dialog";
import { AppSidebar } from "@/components/Sidebar";
import { PageHeader } from "@/components/PageHeader";
import { AvailabilityEmptyState } from "@/components/availability/availability-empty-state";
import { AvailabilityState } from "@/components/availability/availability-state";
import { availabilityPath, clusterPath } from "@/components/availability/routes";
import { hierarchyReturnUrl } from "@/components/availability/use-hierarchy-state";
import { KprSimulationDialog } from "@/components/availability/unit/kpr-simulation-dialog";
import { UnitNotesCard } from "@/components/availability/unit/notes-card";
import { PricingCard } from "@/components/availability/unit/pricing-card";
import { SpecificationCard } from "@/components/availability/unit/specification-card";
import { UnitGallery } from "@/components/availability/unit/unit-gallery";
import { UnitInfoCard } from "@/components/availability/unit/unit-info-card";
import { Button } from "@/components/ui/button";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { useAvailabilityUnit } from "@/hooks/use-availability";
import { errorMessage } from "@/hooks/use-projects";

export default function UnitDetailPage() {
  const router = useRouter();
  const [reservationOpen, setReservationOpen] = useState(false);
  const [kprOpen, setKprOpen] = useState(false);
  const params = useParams<{
    availabilityId: string;
    clusterId: string;
    unitId: string;
  }>();
  const unit = useAvailabilityUnit(
    params.availabilityId,
    params.clusterId,
    params.unitId,
  );
  // Kembali ke halaman hierarchy tempat unit dibuka (beserta filternya); fallback ke lokasi di URL.
  const fallbackHref = clusterPath(params.availabilityId, params.clusterId);
  const goBack = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    router.push(hierarchyReturnUrl(availabilityPath(params.availabilityId), fallbackHref));
  };

  return (
    <SidebarProvider className="overflow-hidden bg-[#f8fafc]">
      <AppSidebar />
      <SidebarInset className="min-w-0 bg-white">
        <PageHeader
          title="Unit"
          breadcrumbs={[
            "Availability & Reservation",
            "Availability",
            "Cluster",
            "Unit",
          ]}
        />
        <main className="min-h-screen px-4 pb-8 pt-4 lg:px-5">
          {unit.isLoading ? (
            <AvailabilityState loading message="Memuat detail unit..." />
          ) : unit.isError ? (
            <AvailabilityState
              message={errorMessage(unit.error, "Gagal memuat detail unit.")}
            />
          ) : unit.data ? (
            <>
              <div className="flex items-center justify-between gap-4">
                <h1 className="text-2xl font-bold tracking-tight text-[#101828]">
                  Detail Unit
                </h1>
                <Button
                  asChild
                  variant="outline"
                  className="h-10 rounded-xl px-4 text-sm font-medium shadow-none"
                >
                  <Link href={fallbackHref} onClick={goBack}>
                    <ArrowLeft className="mr-1.5 size-4" />
                    Kembali ke Hierarchy
                  </Link>
                </Button>
              </div>
              <section className="mt-4 grid grid-cols-1 gap-5 xl:grid-cols-[1.1fr_1fr]">
                <div className="space-y-4">
                  <UnitGallery unit={unit.data} />
                  <SpecificationCard unit={unit.data} />
                </div>
                <div className="space-y-4">
                  <UnitInfoCard unit={unit.data} />
                  <PricingCard
                    unit={unit.data}
                    onReserve={() => setReservationOpen(true)}
                    onSimulate={() => setKprOpen(true)}
                  />
                  <UnitNotesCard />
                </div>
              </section>
              {reservationOpen && (
                <CreateReservationDialog
                  open={reservationOpen}
                  onOpenChange={setReservationOpen}
                  onCreated={(reservation) => {
                    void unit.refetch();
                    router.push(
                      `/reservation/${encodeURIComponent(reservation.id)}/summary`,
                    );
                  }}
                  initialSelection={{
                    projectId: unit.data.projectId,
                    projectName: unit.data.project,
                    unitId: unit.data.id,
                    unitLabel: unit.data.number,
                    price: unit.data.finalPrice,
                  }}
                />
              )}
              {kprOpen && (
                <KprSimulationDialog
                  open={kprOpen}
                  onOpenChange={setKprOpen}
                  unit={unit.data}
                  onReserve={() => {
                    setKprOpen(false);
                    setReservationOpen(true);
                  }}
                />
              )}
            </>
          ) : (
            <AvailabilityEmptyState
              title="Unit tidak ditemukan"
              description="Unit yang Anda buka tidak tersedia atau sudah dipindahkan. Kembali ke halaman hierarchy untuk memilih unit lain."
            />
          )}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
