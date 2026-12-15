"use client";

import { ArrowLeft, LogIn, Pencil, Plus, Search, Trash2, Users } from "lucide-react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { PageHeader } from "@/components/PageHeader";
import { getBreadcrumbTrail } from "@/components/PageHeading";
import { PageIntro } from "@/components/PageIntro";
import { AppSidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Input } from "@/components/ui/input";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { type AdminCompanyUser, useAdminCompany, useDeleteCompanyUser } from "@/hooks/use-super-admin";
import { COMPANY_ROLE_OPTIONS, roleLabel } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { CreateUserDialog, EditCompanyDialog, EditUserDialog } from "../components/company-dialogs";
import { CompanyLogo, CompanyStatus } from "../components/company-identity";

const formatDate = (value: string) => new Date(value).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

export default function AdminCompanyDetailPage() {
  const companyId = String(useParams<{ id: string }>().id ?? "");
  const trail = getBreadcrumbTrail(usePathname());
  const { openCompany } = useAuth();
  const company = useAdminCompany(companyId);
  const remove = useDeleteCompanyUser(companyId);
  const [createOpen, setCreateOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState(false);
  const [editing, setEditing] = useState<AdminCompanyUser | null>(null);
  const [deleting, setDeleting] = useState<AdminCompanyUser | null>(null);
  const [query, setQuery] = useState("");
  const users = company.data?.users ?? [];
  // Jumlah user per role, mis. "1 Admin Perusahaan · 2 Sales · 1 Mandor".
  const roleSummary = COMPANY_ROLE_OPTIONS.map(({ value, label }) => [label, users.filter((user) => user.role === value).length] as const)
    .filter(([, count]) => count > 0)
    .map(([label, count]) => `${count} ${label}`)
    .join(" · ");
  const keyword = query.trim().toLowerCase();
  const rows = users.filter((user) => `${user.name ?? ""} ${user.email}`.toLowerCase().includes(keyword));
  const name = company.data?.name;

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <PageHeader title={name ?? "Detail Company"} breadcrumbs={[...trail, name ?? "Detail"]} />
        <div className="space-y-4 p-4">
          <PageIntro
            icon={Users}
            media={company.data ? <CompanyLogo name={company.data.name} logoUrl={company.data.logoUrl} size="lg" /> : undefined}
            title={name ?? "Detail Company"}
            description={
              company.data ? (
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <CompanyStatus isActive={company.data.isActive} />
                  <span>
                    · {roleSummary || "Belum ada user"} · dibuat {formatDate(company.data.createdAt)}
                  </span>
                  {[company.data.email, company.data.phone, company.data.address].filter(Boolean).map((info) => (
                    <span key={info}>· {info}</span>
                  ))}
                </span>
              ) : (
                "Kelola akun Admin Perusahaan dan Sales di company ini."
              )
            }
            actions={
              <>
                <Button asChild variant="outline">
                  <Link href="/admin/companies">
                    <ArrowLeft className="size-4" />
                    Kembali
                  </Link>
                </Button>
                {company.data && (
                  <Button type="button" variant="outline" onClick={() => setEditingCompany(true)}>
                    <Pencil className="size-4" />
                    Edit Company
                  </Button>
                )}
                {company.data && (
                  <Button
                    type="button"
                    variant="outline"
                    className="border-[#1980C0] text-[#1980C0] hover:text-[#1980C0]"
                    onClick={() => openCompany({ id: companyId, name: company.data!.name })}
                  >
                    <LogIn className="size-4" />
                    Buka Company
                  </Button>
                )}
              </>
            }
          />

          <section className="space-y-4 rounded-xl border border-[#E4E4E7] bg-white p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative sm:w-80">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-[#6b6b6b]" />
                <Input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Cari nama atau email"
                  aria-label="Cari nama atau email"
                  className="h-9 pl-8"
                />
              </div>
              <Button
                type="button"
                onClick={() => setCreateOpen(true)}
                disabled={!company.data}
                className="bg-[#1980C0] text-white hover:bg-[#166ea6]"
              >
                <Plus className="size-4" />
                Tambah User
              </Button>
            </div>

            {company.isLoading ? (
              <Skeleton className="h-60 rounded-xl" />
            ) : company.isError || !company.data ? (
              <div className="rounded-xl border border-dashed border-[#D64545]/40 py-12 text-center text-sm text-[#D64545]">
                Company tidak ditemukan atau gagal dimuat.
              </div>
            ) : rows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E4E4E7] py-12 text-center text-sm text-[#6b6b6b]">
                {keyword ? `Tidak ada user yang cocok dengan "${query.trim()}".` : "Belum ada user. Klik Tambah User untuk menambahkan."}
              </div>
            ) : (
              <div className={cn("overflow-x-auto rounded-xl border border-[#E4E4E7]", company.isFetching && "opacity-70")}>
                <Table className="min-w-[640px]">
                  <TableHeader>
                    <TableRow className="bg-[#F8FAFC]">
                      <TableHead>Nama</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Dibuat</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((user) => (
                      <TableRow key={user.id}>
                        <TableCell className="font-medium text-[#1f1f1f]">{user.name || "-"}</TableCell>
                        <TableCell>{user.email}</TableCell>
                        <TableCell>
                          <span
                            className={cn(
                              "rounded-md px-2 py-0.5 text-xs font-medium",
                              user.role === "owner" ? "bg-[#E8F3FA] text-[#1980C0]" : "bg-[#EEF0F4] text-[#475467]",
                            )}
                          >
                            {roleLabel(user.role)}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium", user.isActive ? "text-[#12833B]" : "text-[#667085]")}>
                            <span aria-hidden="true" className={cn("size-2 rounded-full", user.isActive ? "bg-[#1E9E55]" : "bg-[#98A2B3]")} />
                            {user.isActive ? "Active" : "Inactive"}
                          </span>
                        </TableCell>
                        <TableCell>{formatDate(user.createdAt)}</TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-1">
                            <Button type="button" variant="ghost" size="icon-sm" aria-label={`Edit ${user.email}`} onClick={() => setEditing(user)}>
                              <Pencil className="size-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Hapus ${user.email}`}
                              className="text-[#D64545] hover:text-[#D64545]"
                              onClick={() => setDeleting(user)}
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </section>
        </div>
      </SidebarInset>

      {editingCompany && company.data && <EditCompanyDialog company={company.data} onClose={() => setEditingCompany(false)} />}
      {createOpen && <CreateUserDialog companyId={companyId} open onOpenChange={setCreateOpen} />}
      {editing && <EditUserDialog companyId={companyId} user={editing} onClose={() => setEditing(null)} />}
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
        title="Hapus User"
        description={`Hapus ${deleting?.email ?? "user ini"}? User tidak bisa login lagi dan tindakan ini tidak bisa dibatalkan.`}
        confirmLabel="Hapus"
        loading={remove.isPending}
      />
    </SidebarProvider>
  );
}
