# Rencana Implementasi Cost Management — Tahap 4: WBS & RAB

**Tujuan:** Membangun tahap 4 sesuai [dokumen desain](../specs/2026-12-10-cost-management-wbs-design.md): pohon pekerjaan proyek
dan RAB per kategori CBS.

**Arsitektur:** `presentation -> usecases -> Prisma`, mengikuti `CostProjectUseCase`. Pohon, kode, dan total dihitung di use case
dari baris datar. Frontend memakai TanStack Query, React Hook Form + Zod, dan komponen bersama.

## Sebelum mulai
- [ ] Spec disetujui.
- [ ] Tahap 3 tersedia di branch dasar.
- [ ] Backup DB lokal sebelum migrasi.

Setiap task diakhiri commit. Seluruh tahap 4 adalah satu PR (di atas PR tahap 3).

## Task 1 — Schema dan migrasi
- [ ] Model `CostWbsItem` (relasi induk-anak) dan `CostWbsCost` + relasi di `CostProject`, `CostCategory`, `User`.
- [ ] SQL migrasi dari `prisma migrate diff`, hanya tabel baru; terapkan dengan `migrate deploy`.

## Task 2 — Use case
**File:** `backend/src/usecases/cost/CostWbsUseCase.ts`
- [ ] Baca pohon: kode otomatis, level, leaf, total per baris (Per Item × volume, Borongan apa adanya), ringkasan dan total per kategori.
- [ ] Tambah (maks. 5 tingkat; induk leaf kehilangan biaya/volume), ubah, hapus beserta anak, geser naik/turun — dalam transaksi.
- [ ] Biaya hanya untuk leaf dan hanya kategori CBS proyek.
- [ ] Akses proyek sama dengan tahap 3 (Mandor hanya proyek tempat ia anggota).
- [ ] Penyesuaian `CostProjectUseCase`: hapus proyek ber-WBS → 409; lepas kategori yang dipakai RAB → 409.
- [ ] Test: hitung total, kode, aturan leaf, kedalaman, isolasi company/anggota, geser, hapus.

## Task 3 — Validasi, controller, route
**File:** `backend/src/presentation/validation/costWbs.ts`, `controllers/CostWbsController.ts`, `src/index.ts`
- [ ] Validasi body (angka tidak negatif, batas panjang, daftar biaya tanpa kategori ganda).
- [ ] Route `/api/cost/projects/:id/wbs*` dengan `requirePermission`.
- [ ] Test validasi.
- [ ] Uji API: Admin Perusahaan, Project Manager, Mandor anggota (lihat saja) dan bukan anggota (404), Sales (403), company lain (404).

## Task 4 — Frontend
**File:** `hooks/use-cost-wbs.ts`, `app/cost/projects/[id]/wbs/page.tsx` + komponen, tombol di detail proyek
- [ ] Hook query/mutation; invalidasi WBS dan detail proyek.
- [ ] Halaman ringkasan, tabel pohon (ciutkan/buka), dialog pekerjaan dengan pratinjau total, konfirmasi hapus, semua keadaan.
- [ ] Tombol kelola hanya untuk `cost.planning.manage`.
- [ ] Cek browser: Admin Perusahaan, Project Manager, Mandor.

## Verifikasi akhir
- [ ] Backend: build, lint, test.
- [ ] Frontend: `tsc`, build, lint.
- [ ] Data uji dan script sementara dibersihkan.
