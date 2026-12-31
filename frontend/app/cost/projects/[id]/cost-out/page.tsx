"use client";

import { isAxiosError } from "axios";
import { ArrowUpDown, Check, Eye, MoreVertical, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import { PageHeader } from "@/components/PageHeader";
import { getBreadcrumbTrail } from "@/components/PageHeading";
import { AppSidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TablePagination } from "@/components/ui/table-pagination";
import { type CostOutDetail, type CostOutRow, useCostOuts } from "@/hooks/use-cost-out";
import { errorMessage } from "@/hooks/use-projects";
import api from "@/lib/api";
import { formatRupiah } from "@/lib/helper";
import { hasPermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { CostOutDetailDialog } from "./components/cost-out-detail-dialog";
import { CostOutDialog } from "./components/cost-out-dialog";
import { CostOutStatusBadge } from "./components/cost-out-status";
import { ApproveCostOutDialog, RejectCostOutDialog } from "./components/review-dialogs";

type Tab = "submission" | "history";
const OPEN_STATUSES = ["PENDING", "IN_REVIEW"];
const formatShortDate = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
const formatLongDate = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
const formatQuantity = (value: string) => Number(value).toLocaleString("id-ID", { maximumFractionDigits: 3 });
const wbsLabel = (row: CostOutRow) => (row.wbsItem ? [row.wbsItem.code, row.wbsItem.description].filter(Boolean).join(" ") : "-");

/** Kartu pengajuan pembayaran (Menunggu / Diproses) dengan aksi Detail, Reject, Approve. */
function SubmissionCard({ row, canApprove, onDetail, onApprove, onReject }: { row: CostOutRow; canApprove: boolean; onDetail: () => void; onApprove: () => void; onReject: () => void }) {
  const item = row.firstItem;
  return (
    <article className="rounded-xl border border-neutral-border bg-white px-4 py-3 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <p className="text-sm text-ink-muted">
            {formatShortDate(row.transactionDate)}{row.vendor && ` • ${row.vendor.name}`}
            {row.status === "IN_REVIEW" && <span className="ml-2 rounded-full bg-info-bg px-2 py-0.5 text-xs font-medium text-info">In Review</span>}
          </p>
          <p className="text-sm text-ink-secondary">
            <span className="font-semibold text-ink">WBS: {row.wbsItem?.code ?? "-"}</span>{row.wbsItem && ` - ${row.wbsItem.description}`}
          </p>
          <p className="truncate text-base font-semibold text-ink" title={item?.description ?? row.activityName}>
            {item?.description ?? row.activityName}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {item && <span className="rounded-md bg-primary-surface px-2 py-0.5 text-sm text-primary-pressed">{item.category}</span>}
            {row.itemCount > 1 && <span className="text-sm text-ink-muted">+{row.itemCount - 1} item lainnya</span>}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <Button type="button" variant="outline" size="xs" onClick={onDetail}>
            <Eye className="size-4" />
            Detail
          </Button>
          {item && (
            <p className="text-sm whitespace-nowrap text-ink-secondary tabular-nums">
              {formatQuantity(item.quantity)} × {formatRupiah(Number(item.unitCost))}
            </p>
          )}
        </div>
      </div>
      <div className="mt-3 flex flex-col gap-2 border-t border-neutral-border pt-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-base font-bold text-ink tabular-nums">Total: {formatRupiah(Number(row.totalAmount))}</p>
        {canApprove && (
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" className="border-danger/40 text-danger hover:bg-danger-bg hover:text-danger" onClick={onReject}>
              <X className="size-4" />
              Reject
            </Button>
            <Button type="button" size="sm" className="bg-success text-white hover:bg-success-hover" onClick={onApprove}>
              <Check className="size-4" />
              Approve
            </Button>
          </div>
        )}
      </div>
    </article>
  );
}

/** Pengeluaran proyek: tab Pengajuan (kartu persetujuan) dan History (tabel Approved/Rejected). */
export default function CostOutPage() {
  const { id } = useParams<{ id: string }>();
  const trail = getBreadcrumbTrail(usePathname());
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const canView = hasPermission(user, "cost.out.view");
  const canCreate = hasPermission(user, "cost.out.create");
  const canApprove = hasPermission(user, "cost.out.approve");
  const list = useCostOuts(id);
  const [tab, setTab] = useState<Tab>("submission");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [sortStatus, setSortStatus] = useState<"asc" | "desc" | null>(null);
  const [form, setForm] = useState<{ costOut?: CostOutDetail; direct?: boolean } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [review, setReview] = useState<{ kind: "approve" | "reject"; row: CostOutRow } | null>(null);

  useEffect(() => {
    if (!isLoading && user && !canView) router.replace(`/cost/projects/${id}`);
  }, [canView, id, isLoading, router, user]);

  /** Form ubah butuh detail lengkap (item dan hak ubah); bila tidak boleh diubah, tampilkan detailnya. */
  const startEdit = async (costOutId: string) => {
    try {
      const detail = (await api.get<CostOutDetail>(`/api/cost/projects/${id}/cost-out/${costOutId}`)).data;
      if (detail.canEdit) setForm({ costOut: detail });
      else setOpenId(detail.id);
    } catch (error) {
      toast.error(errorMessage(error, "Gagal memuat pengajuan."));
    }
  };

  const data = list.data;
  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    const scoped = (data?.costOuts ?? []).filter((row) => (tab === "submission" ? OPEN_STATUSES.includes(row.status) : !OPEN_STATUSES.includes(row.status)));
    const matched = query
      ? scoped.filter((row) =>
          [row.activityName, row.vendor?.name ?? "", wbsLabel(row), row.firstItem?.description ?? "", row.firstItem?.category ?? "", formatRupiah(Number(row.totalAmount))].some((text) =>
            text.toLowerCase().includes(query),
          ),
        )
      : scoped;
    if (tab !== "history" || !sortStatus) return matched;
    return [...matched].sort((a, b) => (sortStatus === "asc" ? a.status.localeCompare(b.status) : b.status.localeCompare(a.status)));
  }, [data, search, sortStatus, tab]);

  if (!canView) return null;
  const notFound = isAxiosError(list.error) && list.error.response?.status === 404;
  const totalPages = Math.max(1, Math.ceil(rows.length / limit));
  const currentPage = Math.min(page, totalPages);
  const pageRows = rows.slice((currentPage - 1) * limit, currentPage * limit);
  const switchTab = (next: Tab) => {
    setTab(next);
    setPage(1);
  };

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <PageHeader title="Project Cost Out" breadcrumbs={[...trail, data?.project.name ?? "Detail", "Project Cost Out"]} />
        <div className="space-y-4 p-4">
          <div>
            <h1 className="text-2xl font-bold text-primary-pressed">Project Cost Out</h1>
            <p className="text-primary">Monitor and submit expenses here</p>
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
                  aria-label="Cari pengeluaran"
                  className="pl-9"
                />
              </div>
              {canCreate && (
                <div className="flex shrink-0 gap-2">
                  <Button type="button" size="action" onClick={() => setForm({})} disabled={!data}>
                    <Plus className="size-4" />
                    Ajukan Cost Out
                  </Button>
                  <Button type="button" size="action" variant="outline" className="border-primary text-primary hover:bg-primary-surface hover:text-primary" onClick={() => setForm({ direct: true })} disabled={!data}>
                    <Plus className="size-4" />
                    Record Cost Out
                  </Button>
                </div>
              )}
            </div>

            <div role="tablist" className="flex border-b border-neutral-border bg-neutral-surface">
              {(
                [
                  ["submission", "Pengajuan Pembayaran"],
                  ["history", "History Pembayaran"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={tab === value}
                  onClick={() => switchTab(value)}
                  className={cn(
                    "-mb-px cursor-pointer border-b-2 px-4 py-2 text-sm transition-colors",
                    tab === value ? "border-primary bg-primary-surface font-semibold text-primary" : "border-transparent text-ink-muted hover:text-ink",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            {list.isLoading && !data ? (
              <div className="space-y-3">
                {[0, 1, 2].map((item) => (
                  <Skeleton key={item} className="h-40 rounded-xl" />
                ))}
              </div>
            ) : list.isError || !data ? (
              <div className="rounded-xl border border-dashed border-neutral-border py-16 text-center text-sm text-ink-muted">
                {notFound ? "Proyek tidak ditemukan atau Anda tidak ditugaskan ke proyek ini." : errorMessage(list.error, "Gagal memuat pengeluaran.")}
                {!notFound && (
                  <button type="button" className="ml-1 cursor-pointer font-medium text-danger underline" onClick={() => list.refetch()}>
                    Coba lagi
                  </button>
                )}
              </div>
            ) : tab === "submission" ? (
              pageRows.length === 0 ? (
                <div className="rounded-xl border border-dashed border-neutral-border py-16 text-center text-sm text-ink-muted">
                  {search.trim() ? "Tidak ada pengajuan yang cocok dengan pencarian." : "Tidak ada pengajuan yang menunggu persetujuan."}
                </div>
              ) : (
                <div className="space-y-3">
                  {pageRows.map((row) => (
                    <SubmissionCard
                      key={row.id}
                      row={row}
                      canApprove={canApprove}
                      onDetail={() => setOpenId(row.id)}
                      onApprove={() => setReview({ kind: "approve", row })}
                      onReject={() => setReview({ kind: "reject", row })}
                    />
                  ))}
                </div>
              )
            ) : (
              <div className="overflow-x-auto rounded-xl border border-neutral-border">
                <Table className="min-w-[900px]">
                  <TableHeader>
                    <TableRow className="bg-neutral-surface hover:bg-neutral-surface">
                      <TableHead>Date</TableHead>
                      <TableHead>Activity Name</TableHead>
                      <TableHead>WBS Item</TableHead>
                      <TableHead>Vendor</TableHead>
                      <TableHead>Total Amount</TableHead>
                      <TableHead>
                        <button
                          type="button"
                          className="inline-flex cursor-pointer items-center gap-1"
                          onClick={() => setSortStatus((value) => (value === "asc" ? "desc" : value === "desc" ? null : "asc"))}
                          aria-label="Urutkan status"
                        >
                          Status
                          <ArrowUpDown className={cn("size-3.5", sortStatus && "text-primary")} />
                        </button>
                      </TableHead>
                      <TableHead className="w-20 border-l border-neutral-border text-center">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pageRows.length === 0 ? (
                      <TableRow className="hover:bg-transparent">
                        <TableCell colSpan={7} className="py-14 text-center text-ink-muted">
                          {search.trim() ? "Tidak ada riwayat yang cocok dengan pencarian." : "Belum ada riwayat pembayaran."}
                        </TableCell>
                      </TableRow>
                    ) : (
                      pageRows.map((row) => (
                        <TableRow key={row.id}>
                          <TableCell className="whitespace-nowrap">{formatLongDate(row.transactionDate)}</TableCell>
                          <TableCell className="max-w-48 truncate" title={row.activityName}>
                            {row.activityName}
                          </TableCell>
                          <TableCell className="max-w-44 truncate" title={wbsLabel(row)}>
                            {wbsLabel(row)}
                          </TableCell>
                          <TableCell className="max-w-44 truncate" title={row.vendor?.name}>
                            {row.vendor?.name ?? "-"}
                          </TableCell>
                          <TableCell className="whitespace-nowrap tabular-nums">{formatRupiah(Number(row.totalAmount))}</TableCell>
                          <TableCell>
                            <CostOutStatusBadge status={row.status} />
                          </TableCell>
                          <TableCell className="border-l border-neutral-border text-center">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button type="button" variant="outline" size="icon-sm" aria-label={`Aksi ${row.activityName}`}>
                                  <MoreVertical className="size-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-40">
                                <DropdownMenuItem onSelect={() => setOpenId(row.id)}>
                                  <Eye className="size-4" />
                                  Detail
                                </DropdownMenuItem>
                                {canCreate && (
                                  <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      disabled={row.status === "APPROVED" || row.submittedBy?.id !== user?.id}
                                      onSelect={() => void startEdit(row.id)}
                                    >
                                      <Pencil className="size-4" />
                                      Edit
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      variant="destructive"
                                      disabled={row.status === "APPROVED" || row.submittedBy?.id !== user?.id}
                                      onSelect={() => setOpenId(row.id)}
                                    >
                                      <Trash2 className="size-4" />
                                      Delete
                                    </DropdownMenuItem>
                                  </>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            )}

            {data && rows.length > 0 && (
              <TablePagination
                page={currentPage}
                limit={limit}
                total={rows.length}
                totalPages={totalPages}
                rowCount={pageRows.length}
                onPageChange={setPage}
                onLimitChange={(value) => {
                  setLimit(value);
                  setPage(1);
                }}
              />
            )}
          </section>
        </div>

        {form && data && (
          <CostOutDialog key={form.costOut?.id ?? (form.direct ? "record" : "new")} projectId={id} summary={data.summary} costOut={form.costOut} direct={form.direct} onClose={() => setForm(null)} />
        )}
        {openId && (
          <CostOutDetailDialog
            summary={data?.summary}
            projectId={id}
            costOutId={openId}
            onClose={() => setOpenId(null)}
            onEdit={(detail) => {
              setOpenId(null);
              setForm({ costOut: detail });
            }}
          />
        )}
        {review?.kind === "approve" && <ApproveCostOutDialog projectId={id} target={review.row} summary={data?.summary} onClose={() => setReview(null)} />}
        {review?.kind === "reject" && <RejectCostOutDialog projectId={id} target={review.row} onClose={() => setReview(null)} />}
      </SidebarInset>
    </SidebarProvider>
  );
}
