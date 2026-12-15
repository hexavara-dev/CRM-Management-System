# Rencana Implementasi Cost Management — Tahap 7: Cost Control

**Tujuan:** Membangun tahap 7 sesuai [dokumen desain](../specs/2026-12-10-cost-management-cost-out-design.md): pengajuan
pengeluaran dengan nota dan rincian item, alur persetujuan, dan menu Persetujuan Biaya.

**Arsitektur:** `presentation -> usecases -> Prisma`, mengikuti `CostInUseCase` (upload file per company, hapus file bila
gagal). Frontend memakai TanStack Query, React Hook Form + Zod (`useFieldArray` untuk item), dan komponen bersama.

## Sebelum mulai
- [ ] Spec disetujui.
- [ ] Tahap 6 tersedia di branch dasar.
- [ ] Backup DB lokal sebelum migrasi.

Setiap task diakhiri commit. Seluruh tahap 7 adalah satu PR (di atas PR tahap 6).

## Task 1 — Schema dan migrasi
- [ ] Enum `CostOutStatus`, model `CostOut` dan `CostOutItem` + relasi di `CostProject`, `CostWbsItem`, `CostVendor`,
      `CostCategory`, `User` (pengaju, penyetuju).
- [ ] SQL migrasi dari `prisma migrate diff`, hanya tabel baru; terapkan dengan `migrate deploy`.

## Task 2 — Use case
**File:** `backend/src/usecases/cost/CostOutUseCase.ts`
- [ ] Baca: daftar per proyek (filter status) + ringkasan, detail, pilihan form, antrean persetujuan lintas proyek.
- [ ] Ajukan: validasi WBS paling bawah, vendor aktif, kategori proyek; hitung total; simpan nota lalu data dalam transaksi,
      hapus file bila gagal.
- [ ] Proses / setujui (bukti pembayaran) / tolak (alasan) dengan pengecekan status; hapus oleh pengaju selagi Menunggu.
- [ ] Penjagaan: hapus WBS, tambah sub-pekerjaan, hapus vendor, lepas kategori proyek, hapus proyek (409).
- [ ] Test: hitung total, validasi relasi, transisi status, hak pengaju/penyetuju, isolasi company/anggota, file.

## Task 3 — Validasi, controller, route
**File:** `backend/src/presentation/validation/costOut.ts`, `controllers/CostOutController.ts`, `src/index.ts`
- [ ] Validasi multipart (items JSON, angka dan desimal, tanggal, file wajib dan tipenya) dan alasan tolak.
- [ ] Route `/api/cost/projects/:id/cost-out*` dan `/api/cost/approvals` dengan `requirePermission`.
- [ ] Test validasi.
- [ ] Uji API: Admin Perusahaan, Project Manager, Mandor anggota (ajukan ya, setujui 403), Mandor bukan anggota (404),
      Sales (403), company lain (404), file lintas company (404).

## Task 4 — Frontend
**File:** `hooks/use-cost-out.ts`, `app/cost/projects/[id]/cost-out/page.tsx` + dialog, `app/cost/approvals/page.tsx`,
sidebar, tombol di detail proyek
- [ ] Hook query/mutation; invalidasi daftar, detail, dan antrean.
- [ ] Halaman Cost Control, dialog ajukan (item dinamis, total berjalan, peringatan anggaran), dialog detail dengan aksi.
- [ ] Halaman Persetujuan Biaya + menu sidebar untuk `cost.out.approve`.
- [ ] Cek browser: Admin Perusahaan, Project Manager, Mandor anggota (ajukan tanpa tombol setujui).

## Verifikasi akhir
- [ ] Backend: build, lint, test.
- [ ] Frontend: `tsc`, build, lint.
- [ ] Data uji, file uji, dan script sementara dibersihkan.
