# Rencana Implementasi Cost Management — Tahap 6: Cost In

**Tujuan:** Membangun tahap 6 sesuai [dokumen desain](../specs/2026-12-10-cost-management-cost-in-design.md): pencatatan
pemasukan dengan bukti, pembagian otomatis ke termin, dan status lunas termin.

**Arsitektur:** `presentation -> usecases -> Prisma`, mengikuti `CostTerminUseCase`. Upload bukti mengikuti bukti pembayaran
deal (`DealDetailUseCase.uploadPaymentEvidence`) dengan `localStorage` dan path per company. Frontend memakai TanStack Query,
React Hook Form + Zod, dan komponen bersama.

## Sebelum mulai
- [ ] Spec disetujui.
- [ ] Tahap 5 tersedia di branch dasar.
- [ ] Backup DB lokal sebelum migrasi.

Setiap task diakhiri commit. Seluruh tahap 6 adalah satu PR (di atas PR tahap 5).

## Task 1 — Schema dan migrasi
- [ ] Model `CostIn` dan `CostInAllocation` + relasi di `CostProject`, `CostTermin`, `User`.
- [ ] SQL migrasi dari `prisma migrate diff`, hanya tabel baru; terapkan dengan `migrate deploy`.

## Task 2 — Use case
**File:** `backend/src/usecases/cost/CostInUseCase.ts`
- [ ] Baca: pemasukan dengan pembagian, status termin (diterima, sisa, status), ringkasan.
- [ ] Catat: bagi nominal ke termin kategori yang belum lunas berurutan; tolak bila melebihi sisa; simpan file lalu data
      dalam transaksi, hapus file bila gagal.
- [ ] Hapus: data dan file bukti.
- [ ] Akses proyek sama dengan tahap 4–5, dengan hak `cost.in.view` / `cost.in.create`.
- [ ] Penyesuaian: termin dengan pemasukan tidak bisa dihapus atau diturunkan nominalnya di bawah yang diterima; proyek dengan
      pemasukan tidak bisa dihapus; halaman Termin menampilkan diterima dan status.
- [ ] Test: pembagian berurutan, melebihi sisa, status lunas/sebagian, isolasi company/anggota, hapus beserta file.

## Task 3 — Validasi, controller, route
**File:** `backend/src/presentation/validation/costIn.ts`, `controllers/CostInController.ts`, `src/index.ts`
- [ ] Validasi multipart (kategori, tanggal tidak di masa depan, nominal > 0 maksimal 2 desimal, file wajib dan tipenya).
- [ ] Route `/api/cost/projects/:id/cost-in*` dengan `requirePermission`.
- [ ] Test validasi.
- [ ] Uji API: Admin Perusahaan, Project Manager, Mandor (403), Sales (403), company lain (404), akses file bukti lintas company (404).

## Task 4 — Frontend
**File:** `hooks/use-cost-in.ts`, `app/cost/projects/[id]/cost-in/page.tsx` + dialog, kolom status di halaman Termin, tombol di detail proyek
- [ ] Hook query/mutation (multipart); invalidasi Cost In dan Termin.
- [ ] Halaman ringkasan, status termin, daftar pemasukan, dialog catat dengan pratinjau pembagian, konfirmasi hapus, semua keadaan.
- [ ] Tombol catat/hapus hanya untuk `cost.in.create`; tombol Cost In hanya untuk `cost.in.view`.
- [ ] Cek browser: Admin Perusahaan, Project Manager, Mandor (tanpa tombol dan akses).

## Verifikasi akhir
- [ ] Backend: build, lint, test.
- [ ] Frontend: `tsc`, build, lint.
- [ ] Data uji, file uji, dan script sementara dibersihkan.
