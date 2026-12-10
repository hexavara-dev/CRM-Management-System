"use client";

import { Activity, ArrowLeft, ChartColumn, CalendarRange, HandCoins, ListTree, Receipt, Pencil, Tags, Trash2, Users } from "lucide-react";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { useAuth } from "@/components/auth/auth-provider";
import { PageHeader } from "@/components/PageHeader";
import { getBreadcrumbTrail } from "@/components/PageHeading";
import { AppSidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { COST_CATEGORY_TYPE_LABEL, useCostMasterList } from "@/hooks/use-cost-master";
import { useCostProject, useCostProjectMemberOptions, useCostProjectMutations } from "@/hooks/use-cost-projects";
import { errorMessage } from "@/hooks/use-projects";
import { formatRupiah } from "@/lib/helper";
import { hasPermission } from "@/lib/permissions";
import { ROLE_LABEL } from "@/lib/roles";
import { ProjectDialog } from "../components/project-dialog";
import { ProgressBar, ProjectStatusBadge, formatProjectDate } from "../components/project-status";
import { SelectionDialog } from "../components/selection-dialog";

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-[#6b6b6b]">{label}</dt>
      <dd className="mt-1 text-sm break-words text-[#1f1f1f]">{children}</dd>
    </div>
  );
}

function Section({ icon: Icon, title, count, action, children }: { icon: typeof Users; title: string; count: number; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border border-[#E4E4E7] bg-white p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-semibold text-[#1f1f1f]">
          <Icon className="size-4 text-[#1980C0]" />
          {title}
          <span className="rounded-full bg-[#F2F4F7] px-2 py-0.5 text-xs font-medium text-[#475467]">{count}</span>
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="rounded-lg border border-dashed border-[#E4E4E7] py-8 text-center text-sm text-[#6b6b6b]">{children}</p>
);

export default function CostProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const trail = getBreadcrumbTrail(usePathname());
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const canView = hasPermission(user, "cost.projects.view");
  const canManage = hasPermission(user, "cost.projects.manage");
  const canViewPlanning = hasPermission(user, "cost.planning.view");
  const canViewCostIn = hasPermission(user, "cost.in.view");
  const canViewCostOut = hasPermission(user, "cost.out.view");
  const canViewProgress = hasPermission(user, "cost.progress.view");
  const canViewReport = hasPermission(user, "cost.report.view");
  const project = useCostProject(id);
  const { remove, setMembers, setCategories } = useCostProjectMutations();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [picking, setPicking] = useState<"members" | "categories" | null>(null);
  const memberOptions = useCostProjectMemberOptions(picking === "members");
  const categoryOptions = useCostMasterList("categories", { page: 1, limit: 100, isActive: true });

  useEffect(() => {
    if (!isLoading && user && !canView) router.replace("/cost");
  }, [canView, isLoading, router, user]);

  if (!canView) return null;
  const data = project.data;
  const notFound = isAxiosError(project.error) && project.error.response?.status === 404;

  // Kategori nonaktif yang sudah dipilih tetap ditampilkan agar bisa dipertahankan atau dilepas.
  const categoryChoices = [
    ...(categoryOptions.data?.data ?? []).map((category) => ({ id: category.id, label: category.name, hint: COST_CATEGORY_TYPE_LABEL[category.costType] })),
    ...(data?.categories ?? [])
      .filter(({ category }) => !category.isActive)
      .map(({ category }) => ({ id: category.id, label: category.name, hint: `${COST_CATEGORY_TYPE_LABEL[category.costType]} · Nonaktif` })),
  ];

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <PageHeader title={data?.name ?? "Detail Proyek"} breadcrumbs={[...trail, data?.name ?? "Detail"]} />
        <div className="space-y-4 p-4">
          <Link href="/cost/projects" className="inline-flex items-center gap-1.5 text-sm text-[#1980C0] hover:underline">
            <ArrowLeft className="size-4" />
            Kembali ke daftar proyek
          </Link>

          {project.isLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-48 rounded-xl" />
              <Skeleton className="h-32 rounded-xl" />
            </div>
          ) : project.isError || !data ? (
            <div className="rounded-xl border border-dashed border-[#E4E4E7] bg-white py-16 text-center text-sm text-[#6b6b6b]">
              {notFound ? "Proyek tidak ditemukan atau Anda tidak ditugaskan ke proyek ini." : errorMessage(project.error, "Gagal memuat proyek.")}
              {!notFound && (
                <button type="button" className="ml-1 cursor-pointer font-medium text-[#D64545] underline" onClick={() => project.refetch()}>
                  Coba lagi
                </button>
              )}
            </div>
          ) : (
            <>
              <section className="space-y-5 rounded-xl border border-[#E4E4E7] bg-white p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <h1 className="text-xl font-semibold break-words text-[#1f1f1f]">{data.name}</h1>
                    <ProjectStatusBadge status={data.status} />
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {canViewPlanning && (
                      <Button asChild className="bg-[#1980C0] text-white hover:bg-[#166ea6]">
                        <Link href={`/cost/projects/${data.id}/wbs`}>
                          <ListTree className="size-4" />
                          WBS & RAB
                        </Link>
                      </Button>
                    )}
                    {canViewPlanning && (
                      <Button asChild variant="outline">
                        <Link href={`/cost/projects/${data.id}/termin`}>
                          <CalendarRange className="size-4" />
                          Termin
                        </Link>
                      </Button>
                    )}
                    {canViewCostIn && (
                      <Button asChild variant="outline">
                        <Link href={`/cost/projects/${data.id}/cost-in`}>
                          <HandCoins className="size-4" />
                          Cost In
                        </Link>
                      </Button>
                    )}
                    {canViewCostOut && (
                      <Button asChild variant="outline">
                        <Link href={`/cost/projects/${data.id}/cost-out`}>
                          <Receipt className="size-4" />
                          Cost Control
                        </Link>
                      </Button>
                    )}
                    {canViewProgress && (
                      <Button asChild variant="outline">
                        <Link href={`/cost/projects/${data.id}/progress`}>
                          <Activity className="size-4" />
                          Progress
                        </Link>
                      </Button>
                    )}
                    {canViewReport && (
                      <Button asChild variant="outline">
                        <Link href={`/cost/projects/${data.id}/report`}>
                          <ChartColumn className="size-4" />
                          Cost Report
                        </Link>
                      </Button>
                    )}
                    {canManage && (
                      <>
                        <Button type="button" variant="outline" onClick={() => setEditing(true)}>
                          <Pencil className="size-4" />
                          Ubah
                        </Button>
                        <Button type="button" variant="outline" className="text-[#D64545] hover:text-[#D64545]" onClick={() => setDeleting(true)}>
                          <Trash2 className="size-4" />
                          Hapus
                        </Button>
                      </>
                    )}
                  </div>
                </div>
                <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Info label="Lokasi">{data.location || "-"}</Info>
                  <Info label="Periode">
                    {formatProjectDate(data.startDate)} – {formatProjectDate(data.endDate)}
                  </Info>
                  <Info label="Anggaran">{formatRupiah(Number(data.budget))}</Info>
                  <Info label="Progress">
                    <ProgressBar value={Number(data.progress)} />
                  </Info>
                  <Info label="Termin">{data.isTerminByProgress ? "Berdasarkan progress" : "Tidak berdasarkan progress"}</Info>
                  <Info label="Dibuat oleh">{data.createdBy?.name || data.createdBy?.email || "-"}</Info>
                  <div className="sm:col-span-2">
                    <Info label="Deskripsi">{data.description || "-"}</Info>
                  </div>
                </dl>
              </section>

              <div className="grid gap-4 lg:grid-cols-2">
                <Section
                  icon={Users}
                  title="Anggota Proyek"
                  count={data.members.length}
                  action={
                    canManage && (
                      <Button type="button" variant="outline" size="sm" onClick={() => setPicking("members")}>
                        Atur Anggota
                      </Button>
                    )
                  }
                >
                  {data.members.length === 0 ? (
                    <Empty>Belum ada anggota. {canManage ? "Tambahkan Project Manager atau Mandor yang bertugas." : ""}</Empty>
                  ) : (
                    <ul className="divide-y divide-[#F2F4F7]">
                      {data.members.map(({ id: memberId, user: member }) => (
                        <li key={memberId} className="flex items-center justify-between gap-3 py-2.5">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[#1f1f1f]">{member.name || member.email}</p>
                            <p className="truncate text-xs text-[#6b6b6b]">{member.email}</p>
                          </div>
                          <span className="shrink-0 text-xs text-[#475467]">
                            {ROLE_LABEL[member.role] ?? member.role}
                            {!member.isActive && " · Nonaktif"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Section>

                <Section
                  icon={Tags}
                  title="Kategori CBS"
                  count={data.categories.length}
                  action={
                    canManage && (
                      <Button type="button" variant="outline" size="sm" onClick={() => setPicking("categories")}>
                        Atur Kategori
                      </Button>
                    )
                  }
                >
                  {data.categories.length === 0 ? (
                    <Empty>Belum ada kategori CBS. {canManage ? "Pilih kategori yang akan dipakai untuk RAB proyek ini." : ""}</Empty>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {data.categories.map(({ id: rowId, category }) => (
                        <span key={rowId} className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] px-3 py-1.5 text-sm text-[#1f1f1f]">
                          {category.name}
                          <span className="text-xs text-[#6b6b6b]">
                            {COST_CATEGORY_TYPE_LABEL[category.costType]}
                            {!category.isActive && " · Nonaktif"}
                          </span>
                        </span>
                      ))}
                    </div>
                  )}
                </Section>
              </div>
            </>
          )}
        </div>

        {editing && data && <ProjectDialog project={data} onClose={() => setEditing(false)} />}
        {picking === "members" && data && (
          <SelectionDialog
            title="Atur Anggota Proyek"
            description="Pilih Project Manager atau Mandor aktif yang ditugaskan. Mandor hanya bisa melihat proyek tempat ia menjadi anggota."
            options={(memberOptions.data ?? []).map((option) => ({
              id: option.id,
              label: option.name || option.email,
              hint: `${ROLE_LABEL[option.role] ?? option.role} · ${option.email}`,
            }))}
            initial={data.members.map((member) => member.user.id)}
            loading={memberOptions.isLoading}
            error={memberOptions.isError ? errorMessage(memberOptions.error, "Gagal memuat daftar user.") : undefined}
            emptyText="Belum ada user Project Manager atau Mandor aktif. Tambahkan lewat menu Tim."
            saving={setMembers.isPending}
            onSave={async (userIds) => {
              await setMembers.mutateAsync({ id: data.id, userIds });
            }}
            onClose={() => setPicking(null)}
          />
        )}
        {picking === "categories" && data && (
          <SelectionDialog
            title="Atur Kategori CBS"
            description="Pilih kategori CBS aktif yang dipakai proyek ini."
            options={categoryChoices}
            initial={data.categories.map((row) => row.category.id)}
            loading={categoryOptions.isLoading}
            error={categoryOptions.isError ? errorMessage(categoryOptions.error, "Gagal memuat kategori CBS.") : undefined}
            emptyText="Belum ada kategori CBS aktif. Tambahkan lewat menu Master Data."
            saving={setCategories.isPending}
            onSave={async (categoryIds) => {
              await setCategories.mutateAsync({ id: data.id, categoryIds });
            }}
            onClose={() => setPicking(null)}
          />
        )}
        <ConfirmModal
          isOpen={deleting}
          onClose={() => setDeleting(false)}
          onConfirm={async () => {
            if (!data) return;
            try {
              await remove.mutateAsync(data.id);
              router.replace("/cost/projects");
            } catch {
              // Pesan error ditampilkan oleh mutation.
            }
          }}
          title="Hapus Proyek"
          description={`Hapus proyek "${data?.name ?? ""}"? Anggota dan pilihan kategori CBS proyek ini ikut terhapus. Tindakan ini tidak bisa dibatalkan.`}
          confirmLabel="Hapus"
          loading={remove.isPending}
        />
      </SidebarInset>
    </SidebarProvider>
  );
}
