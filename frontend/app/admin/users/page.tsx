"use client";

import { Pencil, Plus, Search, Trash2, UserCog } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { getBreadcrumbTrail } from "@/components/PageHeading";
import { PageIntro } from "@/components/PageIntro";
import { AppSidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TablePagination } from "@/components/ui/table-pagination";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import {
  type AdminUserFilter,
  type AdminUserListItem,
  useAdminCompanies,
  useAdminUsers,
  useDeleteCompanyUser,
} from "@/hooks/use-super-admin";
import { COMPANY_ROLE_OPTIONS, roleLabel, USER_STATUS_OPTIONS } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { CreateUserDialog, EditUserDialog } from "../companies/components/company-dialogs";

const ALL = "all";
const formatDate = (value: string) => new Date(value).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

export default function AdminUsersPage() {
  const trail = getBreadcrumbTrail(usePathname());
  const companies = useAdminCompanies();
  const [query, setQuery] = useState("");
  const search = useDebouncedValue(query.trim(), 300);
  const [companyId, setCompanyId] = useState<string>();
  const [role, setRole] = useState<AdminUserFilter["role"]>();
  const [status, setStatus] = useState<AdminUserFilter["status"]>();
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const users = useAdminUsers({
    page,
    limit,
    ...(search ? { search } : {}),
    ...(companyId ? { companyId } : {}),
    ...(role ? { role } : {}),
    ...(status ? { status } : {}),
  });
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<AdminUserListItem | null>(null);
  const [deleting, setDeleting] = useState<AdminUserListItem | null>(null);
  const remove = useDeleteCompanyUser(deleting?.company.id ?? "");
  const rows = users.data?.data ?? [];
  const filtered = Boolean(search || companyId || role || status);
  // Setiap perubahan filter kembali ke halaman pertama.
  const resetPage = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setPage(1);
  };

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <PageHeader title={trail.at(-1) ?? "User Management"} breadcrumbs={trail} />
        <div className="space-y-4 p-4">
          <PageIntro
            icon={UserCog}
            title="User Management"
            description="Kelola akun Admin Perusahaan dan Sales di seluruh company, termasuk role dan status aktifnya."
          />

          <section className="space-y-4 rounded-xl border border-[#E4E4E7] bg-white p-4 sm:p-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
              <div className="grid gap-2 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-center">
                <div className="relative sm:col-span-2 lg:w-72">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-[#6b6b6b]" />
                  <Input
                    type="search"
                    value={query}
                    onChange={(event) => {
                      setQuery(event.target.value);
                      setPage(1);
                    }}
                    placeholder="Cari nama atau email"
                    aria-label="Cari nama atau email"
                    className="h-9 pl-8"
                  />
                </div>
                <SearchableSelect
                  value={companyId}
                  onChange={resetPage(setCompanyId)}
                  placeholder="Semua company"
                  options={(companies.data ?? []).map((company) => ({ value: company.id, label: company.name }))}
                  loading={companies.isLoading}
                  className="lg:w-56"
                  triggerClassName="h-9 text-sm"
                />
                <Select value={role ?? ALL} onValueChange={(value) => resetPage(setRole)(value === ALL ? undefined : (value as AdminUserFilter["role"]))}>
                  <SelectTrigger className="h-9 lg:w-44" aria-label="Filter role">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>Semua role</SelectItem>
                    {COMPANY_ROLE_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={status ?? ALL} onValueChange={(value) => resetPage(setStatus)(value === ALL ? undefined : (value as AdminUserFilter["status"]))}>
                  <SelectTrigger className="h-9 lg:w-40" aria-label="Filter status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>Semua status</SelectItem>
                    {USER_STATUS_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button type="button" onClick={() => setCreateOpen(true)} className="bg-[#1980C0] text-white hover:bg-[#166ea6]">
                <Plus className="size-4" />
                Tambah User
              </Button>
            </div>

            {users.isLoading ? (
              <Skeleton className="h-60 rounded-xl" />
            ) : users.isError ? (
              <div className="rounded-xl border border-dashed border-[#D64545]/40 py-12 text-center text-sm text-[#D64545]">
                Gagal memuat user.{" "}
                <button type="button" className="cursor-pointer font-medium underline" onClick={() => users.refetch()}>
                  Coba lagi
                </button>
              </div>
            ) : rows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E4E4E7] py-12 text-center text-sm text-[#6b6b6b]">
                {filtered ? "Tidak ada user yang cocok dengan filter." : "Belum ada user. Klik Tambah User untuk menambahkan."}
              </div>
            ) : (
              <div className={cn("overflow-x-auto rounded-xl border border-[#E4E4E7]", users.isFetching && "opacity-70")}>
                <Table className="min-w-[860px]">
                  <TableHeader>
                    <TableRow className="bg-[#F8FAFC]">
                      <TableHead>Nama</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Company</TableHead>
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
                        <TableCell>{user.company.name}</TableCell>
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

            {users.data && users.data.meta.total > 0 && (
              <TablePagination
                page={page}
                limit={limit}
                total={users.data.meta.total}
                totalPages={users.data.meta.totalPages}
                rowCount={rows.length}
                onPageChange={setPage}
                onLimitChange={(value) => {
                  setLimit(value);
                  setPage(1);
                }}
              />
            )}
          </section>
        </div>
      </SidebarInset>

      {createOpen && <CreateUserDialog open onOpenChange={setCreateOpen} />}
      {editing && <EditUserDialog companyId={editing.company.id} user={editing} onClose={() => setEditing(null)} />}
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
        description={`Hapus ${deleting?.email ?? "user ini"} dari ${deleting?.company.name ?? "company"}? User tidak bisa login lagi dan tindakan ini tidak bisa dibatalkan.`}
        confirmLabel="Hapus"
        loading={remove.isPending}
      />
    </SidebarProvider>
  );
}
