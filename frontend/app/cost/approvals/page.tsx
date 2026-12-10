"use client";

import { ClipboardCheck, Clock } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { PageHeader } from "@/components/PageHeader";
import { getBreadcrumbTrail } from "@/components/PageHeading";
import { AppSidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCostApprovals } from "@/hooks/use-cost-out";
import { errorMessage } from "@/hooks/use-projects";
import { formatRupiah } from "@/lib/helper";
import { hasPermission } from "@/lib/permissions";
import { CostOutDetailDialog } from "../projects/[id]/cost-out/components/cost-out-detail-dialog";
import { CostOutStatusBadge } from "../projects/[id]/cost-out/components/cost-out-status";

const formatDate = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

/** Antrean pengeluaran Menunggu/Diproses dari semua proyek yang bisa dilihat penyetuju. */
export default function CostApprovalsPage() {
  const trail = getBreadcrumbTrail(usePathname());
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const canApprove = hasPermission(user, "cost.out.approve");
  const queue = useCostApprovals();
  const [open, setOpen] = useState<{ projectId: string; id: string } | null>(null);

  useEffect(() => {
    if (!isLoading && user && !canApprove) router.replace("/cost");
  }, [canApprove, isLoading, router, user]);

  if (!canApprove) return null;
  const data = queue.data;
  const rows = data?.costOuts ?? [];

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <PageHeader title="Persetujuan Biaya" breadcrumbs={trail} />
        <div className="space-y-4 p-4">
          {queue.isLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-20 rounded-xl sm:w-80" />
              <Skeleton className="h-64 rounded-xl" />
            </div>
          ) : queue.isError || !data ? (
            <div className="rounded-xl border border-dashed border-[#E4E4E7] bg-white py-16 text-center text-sm text-[#6b6b6b]">
              {errorMessage(queue.error, "Gagal memuat antrean persetujuan.")}
              <button type="button" className="ml-1 cursor-pointer font-medium text-[#D64545] underline" onClick={() => queue.refetch()}>
                Coba lagi
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3 rounded-xl border border-[#E4E4E7] bg-white p-4 sm:w-fit sm:min-w-80">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[#FEF4E6] text-[#B54708]">
                  <Clock className="size-5" />
                </span>
                <div>
                  <p className="text-xs text-[#6b6b6b]">Menunggu persetujuan</p>
                  <p className="text-lg font-semibold text-[#1f1f1f] tabular-nums">{formatRupiah(Number(data.summary.totalAmount))}</p>
                  <p className="text-xs text-[#6b6b6b]">{data.summary.count} pengajuan</p>
                </div>
              </div>

              <section className="space-y-4 rounded-xl border border-[#E4E4E7] bg-white p-4 sm:p-5">
                <div>
                  <h1 className="flex items-center gap-2 text-base font-semibold text-[#1f1f1f]">
                    <ClipboardCheck className="size-4 text-[#1980C0]" />
                    Antrean Persetujuan
                  </h1>
                  <p className="text-sm text-[#6b6b6b]">Pengeluaran yang menunggu atau sedang diproses, paling lama di atas.</p>
                </div>
                {rows.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#E4E4E7] py-12 text-center text-sm text-[#6b6b6b]">Tidak ada pengeluaran yang menunggu persetujuan.</div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-[#E4E4E7]">
                    <Table className="min-w-[940px]">
                      <TableHeader>
                        <TableRow className="bg-[#F8FAFC]">
                          <TableHead>Proyek</TableHead>
                          <TableHead>Tanggal</TableHead>
                          <TableHead className="min-w-44">Kegiatan</TableHead>
                          <TableHead>Vendor</TableHead>
                          <TableHead className="text-right">Total</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Pengaju</TableHead>
                          <TableHead className="text-right">Aksi</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {rows.map((row) => (
                          <TableRow key={row.id}>
                            <TableCell className="break-words">
                              <Link href={`/cost/projects/${row.project.id}/cost-out`} className="font-medium text-[#1980C0] hover:underline">
                                {row.project.name}
                              </Link>
                            </TableCell>
                            <TableCell className="whitespace-nowrap">{formatDate(row.transactionDate)}</TableCell>
                            <TableCell className="break-words">
                              {row.activityName}
                              <p className="text-xs text-[#98A2B3]">{row.wbsItem.description}</p>
                            </TableCell>
                            <TableCell className="break-words">{row.vendor.name}</TableCell>
                            <TableCell className="text-right font-medium whitespace-nowrap tabular-nums">{formatRupiah(Number(row.totalAmount))}</TableCell>
                            <TableCell>
                              <CostOutStatusBadge status={row.status} />
                            </TableCell>
                            <TableCell className="break-words">{row.submittedBy?.name ?? "-"}</TableCell>
                            <TableCell className="text-right">
                              <Button type="button" variant="outline" size="sm" onClick={() => setOpen({ projectId: row.project.id, id: row.id })}>
                                Periksa
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
        {open && <CostOutDetailDialog projectId={open.projectId} costOutId={open.id} onClose={() => setOpen(null)} />}
      </SidebarInset>
    </SidebarProvider>
  );
}
