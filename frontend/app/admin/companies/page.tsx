"use client";

import { Building2, LogIn, Plus, Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { PageHeader } from "@/components/PageHeader";
import { getBreadcrumbTrail } from "@/components/PageHeading";
import { PageIntro } from "@/components/PageIntro";
import { AppSidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAdminCompanies } from "@/hooks/use-super-admin";
import { cn } from "@/lib/utils";
import { CreateCompanyDialog } from "./components/company-dialogs";
import { CompanyLogo, CompanyStatus } from "./components/company-identity";

const formatDate = (value: string) => new Date(value).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

export default function AdminCompaniesPage() {
  const trail = getBreadcrumbTrail(usePathname());
  const companies = useAdminCompanies();
  const { openCompany } = useAuth();
  const [createOpen, setCreateOpen] = useState(false);
  const [query, setQuery] = useState("");
  const keyword = query.trim().toLowerCase();
  const rows = (companies.data ?? []).filter((company) => company.name.toLowerCase().includes(keyword));

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <PageHeader title={trail.at(-1) ?? "Kelola Company"} breadcrumbs={trail} />
        <div className="space-y-4 p-4">
          <PageIntro
            icon={Building2}
            title="Kelola Company"
            description="Kelola company beserta akun Admin Perusahaan dan Sales, atau buka company untuk melihat dan mengelola datanya."
          />

          <section className="space-y-4 rounded-xl border border-[#E4E4E7] bg-white p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative sm:w-80">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-[#6b6b6b]" />
                <Input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Cari nama company"
                  aria-label="Cari nama company"
                  className="h-9 pl-8"
                />
              </div>
              <Button type="button" onClick={() => setCreateOpen(true)} className="bg-[#1980C0] text-white hover:bg-[#166ea6]">
                <Plus className="size-4" />
                Tambah Company
              </Button>
            </div>

            {companies.isLoading ? (
              <Skeleton className="h-60 rounded-xl" />
            ) : companies.isError ? (
              <div className="rounded-xl border border-dashed border-[#D64545]/40 py-12 text-center text-sm text-[#D64545]">
                Gagal memuat company.{" "}
                <button type="button" className="cursor-pointer font-medium underline" onClick={() => companies.refetch()}>
                  Coba lagi
                </button>
              </div>
            ) : rows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E4E4E7] py-12 text-center text-sm text-[#6b6b6b]">
                {keyword ? `Tidak ada company yang cocok dengan "${query.trim()}".` : "Belum ada company. Klik Tambah Company untuk menambahkan."}
              </div>
            ) : (
              <div className={cn("overflow-x-auto rounded-xl border border-[#E4E4E7]", companies.isFetching && "opacity-70")}>
                <Table className="min-w-[840px]">
                  <TableHeader>
                    <TableRow className="bg-[#F8FAFC]">
                      <TableHead>Nama Company</TableHead>
                      <TableHead>Kategori Bisnis</TableHead>
                      <TableHead className="text-right">Admin Perusahaan</TableHead>
                      <TableHead className="text-right">Sales</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Dibuat</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((company) => (
                      <TableRow key={company.id}>
                        <TableCell>
                          <span className="flex items-center gap-3">
                            <CompanyLogo name={company.name} logoUrl={company.logoUrl} />
                            <span className="min-w-0">
                              <span className="block font-medium text-[#1f1f1f]">{company.name}</span>
                              {company.email && <span className="block text-xs text-muted-foreground">{company.email}</span>}
                            </span>
                          </span>
                        </TableCell>
                        <TableCell className="text-sm">{company.businessCategory?.name ?? <span className="text-muted-foreground">—</span>}</TableCell>
                        <TableCell className="text-right">{company.adminCount}</TableCell>
                        <TableCell className="text-right">{company.salesCount}</TableCell>
                        <TableCell>
                          <CompanyStatus isActive={company.isActive} />
                        </TableCell>
                        <TableCell>{formatDate(company.createdAt)}</TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-2">
                            <Button asChild variant="outline" size="sm">
                              <Link href={`/admin/companies/${company.id}`}>Kelola User</Link>
                            </Button>
                            {/* Masuk ke data company dengan hak Admin Perusahaan. */}
                            <Button
                              type="button"
                              size="sm"
                              className="bg-[#1980C0] text-white hover:bg-[#166ea6]"
                              onClick={() => openCompany({ id: company.id, name: company.name })}
                            >
                              <LogIn className="size-4" />
                              Buka Company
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
      {createOpen && <CreateCompanyDialog open onOpenChange={setCreateOpen} />}
    </SidebarProvider>
  );
}
