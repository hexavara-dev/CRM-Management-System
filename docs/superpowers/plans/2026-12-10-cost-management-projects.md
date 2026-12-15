# Rencana Implementasi Cost Management — Tahap 3: Proyek Konstruksi

**Tujuan:** Membangun tahap 3 sesuai [dokumen desain](../specs/2026-12-10-cost-management-projects-design.md): proyek konstruksi,
anggota proyek, dan pemilihan kategori CBS, per company.

**Arsitektur:** `presentation -> usecases -> Prisma`, mengikuti `CostMasterUseCase` tahap 2. Frontend memakai TanStack Query,
React Hook Form + Zod, dan komponen bersama (`PageHeader`, `PageIntro`, `TablePagination`, `ConfirmModal`).

## Sebelum mulai
- [ ] Spec disetujui.
- [ ] Tahap 2 tersedia di branch dasar.
- [ ] Backup DB lokal sebelum migrasi.

Setiap task diakhiri commit. Seluruh tahap 3 adalah satu PR (di atas PR tahap 2).

## Task 1 — Schema dan migrasi
- [ ] Enum `CostProjectStatus`, model `CostProject`, `CostProjectMember`, `CostProjectCategory` + relasi di `Company`, `User`, `CostCategory`.
- [ ] SQL migrasi dari `prisma migrate diff`, hanya `CREATE TABLE` dan foreign key tabel baru; terapkan dengan `migrate deploy`.

## Task 2 — Use case
**File:** `backend/src/usecases/cost/CostProjectUseCase.ts`
- [ ] Daftar (pencarian, filter status, pagination, ringkasan) dengan batas akses: semua proyek bila boleh kelola, selain itu hanya proyek sebagai anggota.
- [ ] Detail, tambah, ubah, hapus; nama unik per company (409); tanggal akhir ≥ mulai.
- [ ] Atur anggota (user aktif, company sama, role PM/Mandor) dan atur CBS (kategori company sama, aktif kecuali yang sudah terpilih), dalam transaksi.
- [ ] Opsi anggota.
- [ ] Hapus kategori master yang dipakai proyek → 409 (penyesuaian `CostMasterUseCase`).
- [ ] Test: isolasi company, batas mandor, duplikat, validasi anggota/CBS, hapus.

## Task 3 — Validasi, controller, route
**File:** `backend/src/presentation/validation/costProject.ts`, `controllers/CostProjectController.ts`, `src/index.ts`
- [ ] Validasi body dan query.
- [ ] Route `/api/cost/projects/*` dengan `requirePermission`.
- [ ] Test validasi.
- [ ] Uji API: Admin Perusahaan, Project Manager, Mandor (anggota/bukan anggota), Sales (403), company lain (404).

## Task 4 — Frontend
**File:** `hooks/use-cost-projects.ts`, `app/cost/projects/page.tsx`, `app/cost/projects/[id]/page.tsx` + komponen, `components/Sidebar.tsx`
- [ ] Hook query/mutation dengan invalidasi daftar dan detail.
- [ ] Halaman daftar, dialog tambah/ubah, halaman detail dengan anggota dan CBS, konfirmasi hapus, semua keadaan.
- [ ] Menu **Proyek Konstruksi** untuk `cost.projects.view`.
- [ ] Cek browser: Admin Perusahaan, Project Manager, Mandor.

## Verifikasi akhir
- [ ] Backend: build, lint, test.
- [ ] Frontend: `tsc`, build, lint.
- [ ] Data uji dan script sementara dibersihkan.
