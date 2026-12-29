"use client";

import { isAxiosError } from "axios";
import { ArrowLeftRight, Eye, HandCoins, MoreVertical, Pencil, Plus, Search, Trash2, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { PageHeader } from "@/components/PageHeader";
import { getBreadcrumbTrail } from "@/components/PageHeading";
import { AppSidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TablePagination } from "@/components/ui/table-pagination";
import { type CostInRow, useCostIn, useCostInMutations } from "@/hooks/use-cost-in";
import { errorMessage } from "@/hooks/use-projects";
import { formatRupiah } from "@/lib/helper";
import { hasPermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { CostInDetail, formatLongDate, terminInfo } from "./components/cost-in-detail";
import { CostInDialog } from "./components/cost-in-dialog";
import { PaymentStatusBadge } from "./components/payment-status";

function SummaryCard({ icon: Icon, label, value, tone = "default" }: { icon: LucideIcon; label: string; value: string; tone?: "default" | "danger" | "success" }) {
  return (
    <div className="rounded-xl border border-neutral-border bg-white p-4">
      <span className="flex size-9 items-center justify-center rounded-lg bg-primary-surface text-primary">
        <Icon className="size-5" />
      </span>
      <p className="mt-3 text-sm text-primary">{label}</p>
      <p
        className={cn(
          "truncate text-xl leading-tight font-bold tabular-nums",
          tone === "danger" ? "text-danger" : tone === "success" ? "text-success" : "text-primary-pressed",
        )}
        title={value}
      >
        {value}
      </p>
    </div>
  );
}

const signedRupiah = (value: number) => (value < 0 ? `-${formatRupiah(Math.abs(value))}` : formatRupiah(value));

/** Pemasukan proyek: terikat termin (per termin) atau flexible (langsung ke proyek), sesuai setting proyek. */
export default function CostInPage() {
  const { id } = useParams<{ id: string }>();
  const trail = getBreadcrumbTrail(usePathname());
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const canView = hasPermission(user, "cost.in.view");
  const canCreate = hasPermission(user, "cost.in.create");
  const overview = useCostIn(id);
  const { remove } = useCostInMutations(id);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [form, setForm] = useState<{ costIn?: CostInRow } | null>(null);
  const [viewing, setViewing] = useState<CostInRow | null>(null);
  const [deleting, setDeleting] = useState<CostInRow | null>(null);

  useEffect(() => {
    if (!isLoading && user && !canView) router.replace(`/cost/projects/${id}`);
  }, [canView, id, isLoading, router, user]);

  const data = overview.data;
  const termins = useMemo(() => data?.termins ?? [], [data]);
  const byTermin = Boolean(data?.project.isTerminByProgress);
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const rows = data?.costIns ?? [];
    if (!query) return rows;
    return rows.filter((row) =>
      [row.description, row.amount, formatRupiah(Number(row.amount)), formatLongDate(row.transactionDate), terminInfo(row, termins)?.label ?? ""].some((text) =>
        text.toLowerCase().includes(query),
      ),
    );
  }, [data, search, termins]);

  if (!canView) return null;
  const notFound = isAxiosError(overview.error) && overview.error.response?.status === 404;
  const budget = Number(data?.project.budget ?? 0);
  const totalIn = Number(data?.summary.totalReceived ?? 0);
  const difference = totalIn - budget;
  const outstanding = Number(data?.summary.outstanding.TERMIN ?? 0) + Number(data?.summary.outstanding.ADENDUM ?? 0);
  const totalPages = Math.max(1, Math.ceil(filtered.length / limit));
  const currentPage = Math.min(page, totalPages);
  const rows = filtered.slice((currentPage - 1) * limit, currentPage * limit);
  const addDisabled = byTermin && (termins.length === 0 || outstanding <= 0);
  const columnCount = (byTermin ? 7 : 3) + 1;

  const actions = (row: CostInRow) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="icon-sm" aria-label={`Aksi pemasukan ${row.description}`}>
          <MoreVertical className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuItem onSelect={() => setViewing(row)}>
          <Eye className="size-4" />
          Detail
        </DropdownMenuItem>
        {canCreate && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setForm({ costIn: row })}>
              <Pencil className="size-4" />
              Edit
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(row)}>
              <Trash2 className="size-4" />
              Delete
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <PageHeader title="Project Cost In" breadcrumbs={[...trail, data?.project.name ?? "Detail", "Project Cost In"]} />
        <div className="space-y-4 p-4">
          <div>
            <h1 className="text-2xl font-bold text-primary-pressed">Project Cost In</h1>
            <p className="text-primary">Monitor and record project income</p>
          </div>

          {overview.isLoading ? (
            <div className="space-y-4">
              <div className="grid gap-3 md:grid-cols-3">
                {[0, 1, 2].map((item) => (
                  <Skeleton key={item} className="h-32 rounded-xl" />
                ))}
              </div>
              <Skeleton className="h-80 rounded-xl" />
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
              <div className="grid gap-3 md:grid-cols-3">
                <SummaryCard icon={Wallet} label="Budget" value={formatRupiah(budget)} />
                <SummaryCard icon={HandCoins} label="Total Cost In" value={formatRupiah(totalIn)} />
                <SummaryCard icon={ArrowLeftRight} label="Different" value={signedRupiah(difference)} tone={difference < 0 ? "danger" : "success"} />
              </div>

              <section className="space-y-4 rounded-xl border border-neutral-border bg-white p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative w-full sm:max-w-sm">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-subtle" />
                    <Input
                      value={search}
                      onChange={(event) => {
                        setSearch(event.target.value);
                        setPage(1);
                      }}
                      placeholder="Search"
                      aria-label="Cari pemasukan"
                      className="pl-9"
                    />
                  </div>
                  {canCreate && (
                    <Button
                      type="button"
                      size="action"
                      onClick={() => setForm({})}
                      disabled={addDisabled}
                      title={termins.length === 0 && byTermin ? "Susun termin terlebih dahulu" : addDisabled ? "Semua termin sudah lunas" : undefined}
                      className="shrink-0"
                    >
                      <Plus className="size-4" />
                      Add Cost In
                    </Button>
                  )}
                </div>

                {byTermin && termins.length === 0 && (
                  <p className="rounded-lg border border-warning-border bg-warning-bg px-4 py-3 text-sm text-warning">
                    Proyek ini terikat termin, tetapi belum ada termin.{" "}
                    {hasPermission(user, "cost.planning.view") ? (
                      <Link href={`/cost/projects/${id}/contract?tab=termin`} className="font-medium underline">
                        Susun termin
                      </Link>
                    ) : (
                      "Susun termin"
                    )}{" "}
                    terlebih dahulu sebelum mencatat pemasukan.
                  </p>
                )}

                <div className="overflow-x-auto rounded-xl border border-neutral-border">
                  <Table className={byTermin ? "min-w-[960px]" : "min-w-[560px]"}>
                    <TableHeader>
                      <TableRow className="bg-neutral-surface hover:bg-neutral-surface">
                        {byTermin ? (
                          <>
                            <TableHead>Termin</TableHead>
                            <TableHead>Nominal Termin</TableHead>
                            <TableHead>Description</TableHead>
                            <TableHead>Nominal Diterima</TableHead>
                            <TableHead>Tanggal Diterima</TableHead>
                            <TableHead>Selisih</TableHead>
                            <TableHead>Status</TableHead>
                          </>
                        ) : (
                          <>
                            <TableHead>Tanggal Diterima</TableHead>
                            <TableHead>Nominal Diterima</TableHead>
                            <TableHead>Description</TableHead>
                          </>
                        )}
                        <TableHead className="w-20 border-l border-neutral-border text-center">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.length === 0 ? (
                        <TableRow className="hover:bg-transparent">
                          <TableCell colSpan={columnCount} className="py-14 text-center text-ink-muted">
                            {search.trim() ? "Tidak ada pemasukan yang cocok dengan pencarian." : "Belum ada pemasukan."}
                          </TableCell>
                        </TableRow>
                      ) : (
                        rows.map((row) => {
                          const termin = terminInfo(row, termins);
                          return (
                            <TableRow key={row.id}>
                              {byTermin ? (
                                <>
                                  <TableCell className="font-medium whitespace-nowrap">{termin?.label ?? "Tanpa Termin"}</TableCell>
                                  <TableCell className="whitespace-nowrap tabular-nums">{termin ? formatRupiah(termin.nominal) : "-"}</TableCell>
                                  <TableCell className="max-w-56 truncate" title={row.description}>
                                    {row.description}
                                  </TableCell>
                                  <TableCell className="whitespace-nowrap tabular-nums">{formatRupiah(Number(row.amount))}</TableCell>
                                  <TableCell className="whitespace-nowrap">{formatLongDate(row.transactionDate)}</TableCell>
                                  <TableCell className="whitespace-nowrap tabular-nums">{termin ? formatRupiah(termin.remaining) : "-"}</TableCell>
                                  <TableCell>{termin ? <PaymentStatusBadge status={termin.status} /> : "-"}</TableCell>
                                </>
                              ) : (
                                <>
                                  <TableCell className="whitespace-nowrap">{formatLongDate(row.transactionDate)}</TableCell>
                                  <TableCell className="whitespace-nowrap tabular-nums">{formatRupiah(Number(row.amount))}</TableCell>
                                  <TableCell className="max-w-md truncate" title={row.description}>
                                    {row.description}
                                  </TableCell>
                                </>
                              )}
                              <TableCell className="border-l border-neutral-border text-center">{actions(row)}</TableCell>
                            </TableRow>
                          );
                        })
                      )}
                    </TableBody>
                  </Table>
                </div>

                {filtered.length > 0 && (
                  <TablePagination
                    page={currentPage}
                    limit={limit}
                    total={filtered.length}
                    totalPages={totalPages}
                    rowCount={rows.length}
                    onPageChange={setPage}
                    onLimitChange={(value) => {
                      setLimit(value);
                      setPage(1);
                    }}
                  />
                )}
              </section>
            </>
          )}
        </div>

        {form && data && <CostInDialog key={form.costIn?.id ?? "new"} projectId={id} data={data} costIn={form.costIn} onClose={() => setForm(null)} />}
        {viewing && data && (
          <CostInDetail
            costIn={viewing}
            termins={termins}
            canManage={canCreate}
            onClose={() => setViewing(null)}
            onEdit={() => {
              setForm({ costIn: viewing });
              setViewing(null);
            }}
            onDelete={() => {
              setDeleting(viewing);
              setViewing(null);
            }}
          />
        )}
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
          variant="split"
          title="Delete Cost In?"
          description={
            deleting
              ? `You are about to permanently delete "${deleting.description}" (${formatRupiah(Number(deleting.amount))}). The proof file will also be deleted and this action cannot be undone.`
              : ""
          }
          confirmLabel="Delete"
          loading={remove.isPending}
        />
      </SidebarInset>
    </SidebarProvider>
  );
}
