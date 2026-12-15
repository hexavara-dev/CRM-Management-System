# Rencana Implementasi Cost Management — Tahap 2: Master Data

**Tujuan:** Membangun tahap 2 sesuai [dokumen desain](../specs/2026-12-09-cost-management-master-data-design.md): kategori CBS,
vendor, dan deskripsi item biaya, per company.

**Arsitektur:** `presentation -> usecases -> Prisma`, mengikuti Konfigurasi Fasilitas (`ProjectFacilityUseCase`). Frontend memakai
TanStack Query, React Hook Form + Zod, dan komponen bersama (`PageHeader`, `PageIntro`, `TablePagination`).

## Sebelum mulai
- [ ] Spec disetujui.
- [ ] Tahap 1 tersedia di branch dasar.
- [ ] Backup DB lokal sebelum migrasi.

Setiap task diakhiri commit. Seluruh tahap 2 adalah satu PR.

## Task 1 — Schema dan migrasi
- [ ] Enum `CostCategoryType`, model `CostCategory`, `CostVendor`, `CostItemDescription` + relasi di `Company` dan `User`.
- [ ] `prisma migrate dev --create-only`, periksa SQL (hanya `CREATE TABLE`), lalu terapkan ke DB lokal.

## Task 2 — Use case
**File:** `backend/src/usecases/cost/CostMasterUseCase.ts`
- [ ] Daftar dengan pencarian, filter status (dan tipe untuk kategori), pagination.
- [ ] Tambah/ubah dengan cek unik per company (409), ubah/hapus hanya data company sendiri (404).
- [ ] Test: isolasi company, duplikat, filter, pagination, hapus.

## Task 3 — Validasi, controller, route
**File:** `backend/src/presentation/validation/costMaster.ts`, `controllers/CostMasterController.ts`, `src/index.ts`
- [ ] Validasi body dan query sesuai spec.
- [ ] Route `/api/cost/master/*` dengan `requirePermission`.
- [ ] Test validasi.
- [ ] Uji API: Admin Perusahaan, Project Manager, Mandor (lihat saja), Sales (403), company lain (404).

## Task 4 — Frontend
**File:** `hooks/use-cost-master.ts`, `app/cost/master/page.tsx` + komponen dialog, `components/Sidebar.tsx`, `lib/permissions`
- [ ] Hook query dan mutation dengan invalidasi per jenis.
- [ ] Halaman tiga tab dengan toolbar, tabel, dialog, konfirmasi hapus, dan semua status.
- [ ] Tombol kelola hanya untuk `cost.master.manage`.
- [ ] Menu **Master Data** untuk `cost.master.view`.
- [ ] Cek browser: Admin Perusahaan, Project Manager, Mandor.

## Task 5 — Verifikasi
- [ ] Backend build, lint, test. Frontend tsc, lint, build.
- [ ] Ringkasan PR.
