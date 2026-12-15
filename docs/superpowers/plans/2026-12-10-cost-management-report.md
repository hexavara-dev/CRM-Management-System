# Rencana Implementasi Cost Management — Tahap 9: Cost Report

**Tujuan:** Membangun tahap 9 sesuai [dokumen desain](../specs/2026-12-10-cost-management-report-design.md): laporan
RAB vs biaya aktual per kategori CBS dan per pekerjaan WBS.

**Arsitektur:** `presentation -> usecases -> Prisma`. Memakai `CostWbsUseCase.tree()` untuk kode, volume, dan RAB, serta
`projectProgress` dari tahap 8. Tanpa tabel baru, jadi tanpa migrasi.

## Sebelum mulai
- [ ] Spec disetujui.
- [ ] Tahap 8 tersedia di branch dasar.

Setiap task diakhiri commit. Seluruh tahap 9 adalah satu PR (di atas PR tahap 8).

## Task 1 — Use case
**File:** `backend/src/usecases/cost/CostReportUseCase.ts`
- [ ] Ringkasan: nilai kontrak, cost in, RAB, aktual (APPROVED), menunggu, sisa, pemakaian, progres fisik.
- [ ] Per kategori CBS dan pohon WBS (induk = jumlah anak).
- [ ] Detail pekerjaan: rincian kategori + pengeluaran disetujui; hanya pekerjaan dalam proyek.
- [ ] Test: hanya APPROVED dihitung aktual, pending terpisah, penjumlahan induk, melebihi RAB, isolasi company/anggota.

## Task 2 — Controller dan route
**File:** `controllers/CostReportController.ts`, `src/index.ts`
- [ ] Route `/api/cost/projects/:id/report*` dengan `requirePermission('cost.report.view')`.
- [ ] Uji API: Admin Perusahaan, Project Manager anggota, Mandor (403), company lain (404), pekerjaan proyek lain (404).

## Task 3 — Frontend
**File:** `hooks/use-cost-report.ts`, `app/cost/projects/[id]/report/page.tsx` + komponen, tombol di detail proyek
- [ ] Kartu, bar pemakaian, tab kategori dan WBS, dialog detail pekerjaan.
- [ ] Keadaan loading, kosong, error, tanpa akses.
- [ ] `tsc`, lint, build; cek browser sebagai owner, PM, dan Mandor (tanpa tombol/redirect).
