"use client";

import { isAxiosError } from "axios";
import { CheckCircle2, FileSignature, FileText, HandCoins, Plus, ReceiptText, Trash2, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { PageHeader } from "@/components/PageHeader";
import { getBreadcrumbTrail } from "@/components/PageHeading";
import { AppSidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { type CostInRow, useCostIn, useCostInMutations } from "@/hooks/use-cost-in";
import { COST_TERMIN_CATEGORY_LABEL } from "@/hooks/use-cost-termins";
import { errorMessage } from "@/hooks/use-projects";
import { formatRupiah } from "@/lib/helper";
import { hasPermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { CostInDialog } from "./components/cost-in-dialog";
import { PaymentStatusBadge } from "./components/payment-status";

function SummaryCard({ icon: Icon, label, value, note, tone = "blue" }: { icon: LucideIcon; label: string; value: string; note?: string; tone?: "blue" | "green" | "amber" }) {
  const toneClass = { blue: "bg-primary-surface text-primary", green: "bg-success-bg text-success", amber: "bg-warning-bg text-warning" }[tone];
  return (
    <div className="flex items-center gap-3 rounded-xl border border-neutral-border bg-white p-4">
      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", toneClass)}>
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-ink-muted">{label}</p>
        <p className="truncate text-lg font-semibold text-ink tabular-nums">{value}</p>
        {note && <p className="text-xs text-ink-muted">{note}</p>}
      </div>
    </div>
  );
}

const formatDate = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

/** Pemasukan proyek dari pemberi kerja dan status pembayaran setiap termin. */
export default function CostInPage() {
  const { id } = useParams<{ id: string }>();
  const trail = getBreadcrumbTrail(usePathname());
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const canView = hasPermission(user, "cost.in.view");
  const canCreate = hasPermission(user, "cost.in.create");
  const overview = useCostIn(id);
  const { remove } = useCostInMutations(id);
  const [recording, setRecording] = useState(false);
  const [deleting, setDeleting] = useState<CostInRow | null>(null);

  useEffect(() => {
    if (!isLoading && user && !canView) router.replace(`/cost/projects/${id}`);
  }, [canView, id, isLoading, router, user]);

  if (!canView) return null;
  const data = overview.data;
  const notFound = isAxiosError(overview.error) && overview.error.response?.status === 404;
  const termins = data?.termins ?? [];
  const costIns = data?.costIns ?? [];
  const outstanding = Number(data?.summary.outstanding.TERMIN ?? 0) + Number(data?.summary.outstanding.ADENDUM ?? 0);

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <PageHeader title="Cost In" breadcrumbs={[...trail, data?.project.name ?? "Detail", "Cost In"]} />
        <div className="space-y-4 p-4">

          {overview.isLoading ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map((item) => (
                  <Skeleton key={item} className="h-20 rounded-xl" />
                ))}
              </div>
              <Skeleton className="h-48 rounded-xl" />
              <Skeleton className="h-48 rounded-xl" />
            </div>
          ) : overview.isError || !data ? (
            <div className="rounded-xl border border-dashed border-neutral-border bg-white py-16 text-center text-sm text-ink-muted">
              {notFound ? "Proyek tidak ditemukan atau Anda tidak ditugaskan ke proyek ini." : errorMessage(overview.error, "Gagal memuat pemasukan.")}
              {!notFound && (
                <button type="button" className="ml-1 cursor-pointer font-medium text-danger underline" onClick={() => overview.refetch()}>
                  Coba lagi
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <SummaryCard icon={FileSignature} label="Nilai kontrak" value={formatRupiah(Number(data.summary.contractValue))} note="Anggaran + adendum" />
                <SummaryCard icon={Wallet} label="Total diterima" value={formatRupiah(Number(data.summary.totalReceived))} tone="green" />
                <SummaryCard icon={ReceiptText} label="Sisa tagihan" value={formatRupiah(outstanding)} note="Dari termin dan adendum" tone={outstanding > 0 ? "amber" : "green"} />
                <SummaryCard icon={CheckCircle2} label="Termin lunas" value={`${data.summary.paidTermins} dari ${data.summary.terminCount}`} />
              </div>

              <section className="space-y-4 rounded-xl border border-neutral-border bg-white p-4 sm:p-5">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
                    <ReceiptText className="size-4 text-primary" />
                    Status Termin
                  </h2>
                  <p className="text-sm text-ink-muted">Jumlah yang sudah diterima untuk setiap termin dan adendum.</p>
                </div>
                {termins.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-neutral-border py-12 text-center text-sm text-ink-muted">
                    Belum ada termin.{" "}
                    {hasPermission(user, "cost.planning.view") ? (
                      <>
                        <Link href={`/cost/projects/${id}/termin`} className="font-medium text-primary hover:underline">
                          Susun termin
                        </Link>{" "}
                        terlebih dahulu sebelum mencatat pemasukan.
                      </>
                    ) : (
                      "Termin perlu disusun terlebih dahulu sebelum mencatat pemasukan."
                    )}
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-neutral-border">
                    <Table className="min-w-[640px]">
                      <TableHeader>
                        <TableRow className="bg-neutral-surface">
                          <TableHead>Termin</TableHead>
                          <TableHead className="text-right">Nominal</TableHead>
                          <TableHead className="text-right">Diterima</TableHead>
                          <TableHead className="text-right">Sisa</TableHead>
                          <TableHead>Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {termins.map((termin) => (
                          <TableRow key={termin.id}>
                            <TableCell className={cn("font-medium whitespace-nowrap", termin.category === "ADENDUM" && "text-[#6941C6]")}>{termin.label}</TableCell>
                            <TableCell className="text-right whitespace-nowrap tabular-nums">{formatRupiah(Number(termin.nominal))}</TableCell>
                            <TableCell className="text-right whitespace-nowrap tabular-nums">{formatRupiah(Number(termin.received))}</TableCell>
                            <TableCell className="text-right whitespace-nowrap tabular-nums">{formatRupiah(Number(termin.remaining))}</TableCell>
                            <TableCell>
                              <PaymentStatusBadge status={termin.status} />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </section>

              <section className="space-y-4 rounded-xl border border-neutral-border bg-white p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h1 className="flex items-center gap-2 text-base font-semibold text-ink">
                      <HandCoins className="size-4 text-primary" />
                      Pemasukan
                    </h1>
                    <p className="text-sm text-ink-muted">{data.project.name} · pembayaran yang diterima dari pemberi kerja</p>
                  </div>
                  {canCreate && (
                    <Button
                      type="button"
                      onClick={() => setRecording(true)}
                      disabled={termins.length === 0 || outstanding <= 0}
                      title={termins.length === 0 ? "Susun termin terlebih dahulu" : outstanding <= 0 ? "Semua termin sudah lunas" : undefined}
                      className="shrink-0 bg-primary text-white hover:bg-primary-hover"
                    >
                      <Plus className="size-4" />
                      Catat Pemasukan
                    </Button>
                  )}
                </div>

                {costIns.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-neutral-border py-12 text-center text-sm text-ink-muted">
                    Belum ada pemasukan. {canCreate && termins.length > 0 ? "Klik Catat Pemasukan saat pembayaran diterima." : ""}
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-neutral-border">
                    <Table className="min-w-[860px]">
                      <TableHeader>
                        <TableRow className="bg-neutral-surface">
                          <TableHead>Tanggal</TableHead>
                          <TableHead>Kategori</TableHead>
                          <TableHead className="min-w-48">Keterangan</TableHead>
                          <TableHead className="text-right">Nominal</TableHead>
                          <TableHead>Masuk ke</TableHead>
                          <TableHead>Bukti</TableHead>
                          {canCreate && <TableHead className="text-right">Aksi</TableHead>}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {costIns.map((costIn) => (
                          <TableRow key={costIn.id}>
                            <TableCell className="whitespace-nowrap">{formatDate(costIn.transactionDate)}</TableCell>
                            <TableCell className={cn(costIn.category === "ADENDUM" && "text-[#6941C6]")}>{COST_TERMIN_CATEGORY_LABEL[costIn.category]}</TableCell>
                            <TableCell className="max-w-xs break-words">
                              {costIn.description}
                              {costIn.createdBy?.name && <p className="text-xs text-ink-subtle">oleh {costIn.createdBy.name}</p>}
                            </TableCell>
                            <TableCell className="text-right font-medium whitespace-nowrap tabular-nums">{formatRupiah(Number(costIn.amount))}</TableCell>
                            <TableCell>
                              <ul className="space-y-0.5 text-xs text-ink-secondary">
                                {costIn.allocations.map((allocation) => (
                                  <li key={allocation.terminId} className="whitespace-nowrap">
                                    {allocation.label}: <span className="tabular-nums">{formatRupiah(Number(allocation.amount))}</span>
                                  </li>
                                ))}
                              </ul>
                            </TableCell>
                            <TableCell className="max-w-40">
                              <a
                                href={costIn.proofFileUrl}
                                target="_blank"
                                rel="noreferrer"
                                title={costIn.proofFileName}
                                className="inline-flex max-w-full items-center gap-1 font-medium text-[#1570EF] hover:underline"
                              >
                                <FileText className="size-3.5 shrink-0" />
                                <span className="truncate">{costIn.proofFileName}</span>
                              </a>
                            </TableCell>
                            {canCreate && (
                              <TableCell className="text-right">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label={`Hapus pemasukan ${costIn.description}`}
                                  className="text-danger hover:text-danger"
                                  onClick={() => setDeleting(costIn)}
                                >
                                  <Trash2 className="size-4" />
                                </Button>
                              </TableCell>
                            )}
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

        {recording && data && <CostInDialog projectId={id} data={data} onClose={() => setRecording(false)} />}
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
          title="Hapus Pemasukan"
          description={
            deleting
              ? `Hapus pemasukan "${deleting.description}" sebesar ${formatRupiah(Number(deleting.amount))}? Pembagian ke termin dan file buktinya ikut terhapus.`
              : ""
          }
          confirmLabel="Hapus"
          loading={remove.isPending}
        />
      </SidebarInset>
    </SidebarProvider>
  );
}
