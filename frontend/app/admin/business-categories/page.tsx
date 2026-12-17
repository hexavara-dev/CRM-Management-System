"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Layers, Pencil, Plus, Search, Settings2, Trash2 } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { z } from "zod";
import { PageHeader } from "@/components/PageHeader";
import { getBreadcrumbTrail } from "@/components/PageHeading";
import { PageIntro } from "@/components/PageIntro";
import { AppSidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormInput } from "@/components/ui/form-input";
import { FormTextarea } from "@/components/ui/form-textarea";
import { Input } from "@/components/ui/input";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  type BusinessCategory,
  useBusinessCategories,
  useCreateBusinessCategory,
  useDeleteBusinessCategory,
  useUpdateBusinessCategory,
} from "@/hooks/use-super-admin";
import { cn } from "@/lib/utils";

// Sama dengan aturan backend: nama 1-100 karakter, deskripsi maks 255.
const schema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Wajib diisi.")
    .max(100, "Maksimal 100 karakter."),
  description: z.string().trim().max(255, "Maksimal 255 karakter."),
});

/** Tanpa category: tambah; dengan category: edit. Render hanya saat dibuka agar nilai awal selalu terbaru. */
function CategoryDialog({
  category,
  onClose,
}: { category?: BusinessCategory; onClose: () => void }) {
  const create = useCreateBusinessCategory();
  const update = useUpdateBusinessCategory();
  const busy = create.isPending || update.isPending;
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: category?.name ?? "",
      description: category?.description ?? "",
    },
  });
  const submit = form.handleSubmit(async ({ name, description }) => {
    const input = { name, description: description || null };
    if (category) await update.mutateAsync({ id: category.id, ...input });
    else await create.mutateAsync(input);
    onClose();
  });
  return (
    <Dialog open onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {category ? "Edit Kategori Bisnis" : "Tambah Kategori Bisnis"}
          </DialogTitle>
          <DialogDescription>
            {category
              ? "Perbarui nama dan deskripsi kategori."
              : "Template konfigurasi dibuat otomatis berisi data bawaan. Atur isinya lewat tombol Atur Template."}
          </DialogDescription>
        </DialogHeader>
        <FormProvider {...form}>
          <form onSubmit={submit} className="grid gap-4">
            <FormInput
              name="name"
              label="Nama Kategori"
              placeholder="Properti"
            />
            <FormTextarea
              name="description"
              label="Deskripsi"
              placeholder="Opsional"
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={busy}
              >
                Batal
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "Menyimpan..." : "Simpan"}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}

export default function BusinessCategoriesPage() {
  const trail = getBreadcrumbTrail(usePathname());
  const categories = useBusinessCategories();
  const remove = useDeleteBusinessCategory();
  const [editing, setEditing] = useState<BusinessCategory | "new" | null>(null);
  const [deleting, setDeleting] = useState<BusinessCategory | null>(null);
  const [query, setQuery] = useState("");
  const keyword = query.trim().toLowerCase();
  const rows = (categories.data ?? []).filter((category) =>
    category.name.toLowerCase().includes(keyword),
  );

  return (
    <SidebarProvider className="overflow-hidden">
      <AppSidebar />
      <SidebarInset className="w-0">
        <PageHeader
          title={trail.at(-1) ?? "Kategori Bisnis"}
          breadcrumbs={trail}
        />
        <div className="space-y-4 p-4">
          <PageIntro
            icon={Layers}
            title="Kategori Bisnis"
            description="Setiap kategori punya template konfigurasi CRM dan Product Management. Company baru dengan kategori ini mendapat salinan template saat dibuat; perubahan template setelahnya tidak memengaruhi company yang sudah ada."
          />

          <section className="space-y-4 rounded-xl border border-[#E4E4E7] bg-white p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative sm:w-80">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-[#6b6b6b]" />
                <Input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Cari kategori"
                  aria-label="Cari kategori"
                  className="h-9 pl-8"
                />
              </div>
              <Button
                type="button"
                onClick={() => setEditing("new")}
                className="bg-[#1980C0] text-white hover:bg-[#166ea6]"
              >
                <Plus className="size-4" />
                Tambah Kategori
              </Button>
            </div>

            {categories.isLoading ? (
              <Skeleton className="h-60 rounded-xl" />
            ) : categories.isError ? (
              <div className="rounded-xl border border-dashed border-[#D64545]/40 py-12 text-center text-sm text-[#D64545]">
                Gagal memuat kategori bisnis.{" "}
                <button
                  type="button"
                  className="cursor-pointer font-medium underline"
                  onClick={() => categories.refetch()}
                >
                  Coba lagi
                </button>
              </div>
            ) : rows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E4E4E7] py-12 text-center text-sm text-[#6b6b6b]">
                {keyword
                  ? `Tidak ada kategori yang cocok dengan "${query.trim()}".`
                  : "Belum ada kategori bisnis. Klik Tambah Kategori untuk menambahkan."}
              </div>
            ) : (
              <div
                className={cn(
                  "overflow-x-auto rounded-xl border border-[#E4E4E7]",
                  categories.isFetching && "opacity-70",
                )}
              >
                <Table className="min-w-[720px]">
                  <TableHeader>
                    <TableRow className="bg-[#F8FAFC]">
                      <TableHead>Nama Kategori</TableHead>
                      <TableHead className="text-right">Company</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((category) => (
                      <TableRow key={category.id}>
                        <TableCell>
                          <span className="block font-medium text-[#1f1f1f]">
                            {category.name}
                          </span>
                          {category.description && (
                            <span className="block text-xs text-muted-foreground">
                              {category.description}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          {category.companyCount}
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setEditing(category)}
                            >
                              <Pencil className="size-4" />
                              Edit
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="text-[#D64545] hover:text-[#D64545]"
                              onClick={() => setDeleting(category)}
                            >
                              <Trash2 className="size-4" />
                              Hapus
                            </Button>
                            <Button asChild size="sm" className="bg-[#1980C0] text-white hover:bg-[#166ea6]">
                              <Link href={`/admin/business-categories/${category.id}`}>
                                <Settings2 className="size-4" />
                                Atur Template
                              </Link>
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
      {editing && (
        <CategoryDialog
          category={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
      <ConfirmModal
        isOpen={Boolean(deleting)}
        onClose={() => !remove.isPending && setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return;
          remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) });
        }}
        title="Hapus Kategori Bisnis"
        description={
          <>
            Kategori <b>{deleting?.name}</b> beserta template konfigurasinya
            akan dihapus.
            {deleting?.companyCount
              ? ` ${deleting.companyCount} company yang memakai kategori ini tetap ada dengan konfigurasinya sendiri, hanya kategorinya dikosongkan.`
              : ""}
          </>
        }
        tone="destructive"
        confirmLabel="Hapus"
        loading={remove.isPending}
        loadingLabel="Menghapus..."
      />
    </SidebarProvider>
  );
}
