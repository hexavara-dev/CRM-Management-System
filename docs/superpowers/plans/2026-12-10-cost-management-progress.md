# Rencana Implementasi Cost Management — Tahap 8: Progress Monitoring

**Tujuan:** Membangun tahap 8 sesuai [dokumen desain](../specs/2026-12-10-cost-management-progress-design.md): laporan
progres dengan foto, progres proyek berbobot RAB, realisasi per termin, dan kurva S.

**Arsitektur:** `presentation -> usecases -> Prisma`, mengikuti `CostOutUseCase` (upload per company, hapus file bila
gagal) dan memakai `CostWbsUseCase.tree()` untuk kode, volume, dan nilai RAB pekerjaan. Frontend memakai TanStack Query,
React Hook Form + Zod, ApexCharts (`dynamic`, tanpa SSR), dan komponen bersama.

## Sebelum mulai
- [ ] Spec disetujui.
- [ ] Tahap 7 tersedia di branch dasar.
- [ ] Backup DB lokal sebelum migrasi.

Setiap task diakhiri commit. Seluruh tahap 8 adalah satu PR (di atas PR tahap 7).

## Task 1 — Schema dan migrasi
- [ ] Model `CostProgressReport` dan `CostProgressPhoto` + relasi di `CostProject`, `CostWbsItem`, `User`.
- [ ] SQL migrasi dari `prisma migrate diff`, hanya tabel baru; terapkan dengan `migrate deploy`.

## Task 2 — Use case
**File:** `backend/src/usecases/cost/CostProgressUseCase.ts`
- [ ] Baca: ringkasan, per pekerjaan, realisasi per termin (isi alokasi berurutan), kurva S mingguan, riwayat + foto.
- [ ] Catat: validasi pekerjaan dan sisa volume, tanggal; simpan foto lalu data dalam transaksi; hitung ulang progres proyek;
      hapus file bila gagal.
- [ ] Hapus: pelapor/pengelola; foto ikut terhapus; hitung ulang progres proyek.
- [ ] Penjagaan WBS: hapus, tambah sub-pekerjaan (409), turunkan volume di bawah yang dilaporkan (400).
- [ ] Test: bobot RAB, batas volume, realisasi termin, kurva, hak hapus, isolasi company/anggota, file.

## Task 3 — Validasi, controller, route
**File:** `backend/src/presentation/validation/costProgress.ts`, `controllers/CostProgressController.ts`, `src/index.ts`
- [ ] Validasi multipart (tanggal, volume desimal, keterangan, 1–5 foto bertipe gambar).
- [ ] Route `/api/cost/projects/:id/progress*` dengan `requirePermission`.
- [ ] Test validasi.
- [ ] Uji API: Admin Perusahaan, Project Manager, Mandor anggota (catat ya, hapus milik orang lain 403), Mandor bukan
      anggota (404), Sales (403), company lain (404), foto lintas company (404).

## Task 4 — Frontend
**File:** `hooks/use-cost-progress.ts`, `app/cost/projects/[id]/progress/page.tsx` + dialog + kurva, tombol di detail proyek
- [ ] Hook query/mutation (multipart); invalidasi progres, riwayat, WBS, dan proyek.
- [ ] Halaman ringkasan, kurva S, tabel pekerjaan dan termin, riwayat dengan foto, dialog catat, konfirmasi hapus.
- [ ] Tombol catat hanya untuk `cost.progress.create`; tombol Progress hanya untuk `cost.progress.view`.
- [ ] Cek browser: Admin Perusahaan, Project Manager, Mandor anggota.

## Verifikasi akhir
- [ ] Backend: build, lint, test.
- [ ] Frontend: `tsc`, build, lint.
- [ ] Data uji, file uji, dan script sementara dibersihkan.
