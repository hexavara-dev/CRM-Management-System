# Rencana Implementasi Cost Management — Tahap 5: Termin & Alokasi Volume

**Tujuan:** Membangun tahap 5 sesuai [dokumen desain](../specs/2026-12-10-cost-management-termin-design.md): termin, adendum,
dan alokasi volume pekerjaan WBS per termin.

**Arsitektur:** `presentation -> usecases -> Prisma`, mengikuti `CostWbsUseCase`. Nomor termin, nilai rencana, dan sisa volume
dihitung di use case. Frontend memakai TanStack Query, React Hook Form + Zod, dan komponen bersama.

## Sebelum mulai
- [ ] Spec disetujui.
- [ ] Tahap 4 tersedia di branch dasar.
- [ ] Backup DB lokal sebelum migrasi.

Setiap task diakhiri commit. Seluruh tahap 5 adalah satu PR (di atas PR tahap 4).

## Task 1 — Schema dan migrasi
- [ ] Enum `CostTerminCategory`, model `CostTermin` dan `CostTerminAllocation` + relasi di `CostProject`, `CostWbsItem`, `User`.
- [ ] SQL migrasi dari `prisma migrate diff`, hanya tabel baru; terapkan dengan `migrate deploy`.

## Task 2 — Use case
**File:** `backend/src/usecases/cost/CostTerminUseCase.ts`
- [ ] Baca: nomor per kategori, nilai rencana per termin, pekerjaan leaf dengan alokasi dan sisa, ringkasan.
- [ ] Tambah, ubah, hapus termin dengan aturan persentase (naik bertahap, 0–100, hanya proyek berbasis progress).
- [ ] Atur alokasi satu termin dalam transaksi: leaf proyek yang sama, volume > 0, total tidak melebihi volume pekerjaan.
- [ ] Akses proyek sama dengan tahap 4.
- [ ] Penyesuaian `CostWbsUseCase`: volume di bawah total alokasi → 400; beri sub-pekerjaan pada pekerjaan yang sudah dialokasikan → 409.
- [ ] Test: penomoran, persentase, nilai rencana, alokasi melebihi volume, isolasi company/anggota, hapus.

## Task 3 — Validasi, controller, route
**File:** `backend/src/presentation/validation/costTermin.ts`, `controllers/CostTerminController.ts`, `src/index.ts`
- [ ] Validasi body (angka tidak negatif, desimal sesuai kolom, alokasi tanpa pekerjaan ganda).
- [ ] Route `/api/cost/projects/:id/termins*` dengan `requirePermission`.
- [ ] Test validasi.
- [ ] Uji API: Admin Perusahaan, Project Manager, Mandor anggota (lihat saja) dan bukan anggota (404), Sales (403), company lain (404).

## Task 4 — Frontend
**File:** `hooks/use-cost-termins.ts`, `app/cost/projects/[id]/termin/page.tsx` + komponen, tombol di detail proyek
- [ ] Hook query/mutation; invalidasi termin, WBS, dan detail proyek.
- [ ] Halaman ringkasan, tabel termin, tabel alokasi, dialog termin dan dialog alokasi, konfirmasi hapus, semua keadaan.
- [ ] Tombol kelola hanya untuk `cost.planning.manage`.
- [ ] Cek browser: Admin Perusahaan, Project Manager, Mandor.

## Verifikasi akhir
- [ ] Backend: build, lint, test.
- [ ] Frontend: `tsc`, build, lint.
- [ ] Data uji dan script sementara dibersihkan.
