# Rencana Implementasi Cost Management — Schedule Timeline

**Tujuan:** Membangun Schedule Timeline sesuai [dokumen desain](../specs/2026-12-21-cost-schedule-timeline-design.md).

**Arsitektur:** `presentation -> usecases -> Prisma`. Perhitungan minggu dan rencana berupa fungsi murni di satu file,
dipakai `CostScheduleUseCase` dan `CostProgressUseCase`. Pohon WBS dari `CostWbsUseCase.tree()`.

Branch `feat/cost-schedule-timeline`, satu PR. Setiap tahap dilaporkan dan menunggu persetujuan sebelum lanjut.
Commit hanya bila diminta.

## Sebelum mulai
- [ ] Spec disetujui.

## Tahap 1 — Database dan API
**File:** `prisma/schema.prisma`, migrasi `add_cost_schedule`, `usecases/cost/costSchedule.ts`,
`usecases/cost/CostScheduleUseCase.ts`, `presentation/validation/costSchedule.ts`,
`presentation/controllers/CostScheduleController.ts`, `src/index.ts`
- [ ] Model `CostScheduleWeek` dan migrasi manual (hanya tabel baru); user menjalankan `npx prisma migrate deploy`.
- [ ] Fungsi murni: daftar minggu proyek, bulan sebuah minggu, rencana pada tanggal T, kelengkapan, status.
- [ ] Use case baca dan simpan; validasi leaf, Senin, rentang proyek, duplikat, dan total ≤ 100%.
- [ ] Penjagaan: `makeParent` di WBS menghapus jadwal; ubah tanggal proyek menolak bila memotong jadwal.
- [ ] Deskripsi permission `cost.planning.*`.
- [ ] Test: batas minggu dan bulan, minggu terpotong, total > 100%, induk ditolak, isolasi company dan anggota, penjagaan.

## Tahap 2 — Halaman dan Gantt Chart
**File:** `hooks/use-cost-schedule.ts`, `app/cost/projects/[id]/schedule/page.tsx` + `components/`,
`components/CostProjectNav.tsx`, dialog konfirmasi di halaman WBS
- [ ] Menu aktif, kartu, baris alat, dan keadaan loading/kosong/error.
- [ ] Tabel sticky dengan kolom waktu yang hanya dirender saat terlihat; lipat induk dan search.
- [ ] Gantt Mingguan dan Bulanan: lihat, edit dengan klik, bagi rata otomatis, Batal, Simpan, peringatan keluar.

## Tahap 3 — Presentase
- [x] Tampilan lihat dan edit Mingguan/Bulanan, kolom Total dengan tanda hijau/kuning.
- [x] Batas 100% di tempat, kolom nonaktif saat penuh, pembagian angka bulan ke minggu.

## Tahap 4 — Planned vs actual
**File:** `usecases/cost/CostProgressUseCase.ts`, halaman Progress
- [x] Rencana hari ini, selisih, dan kurva S memakai jadwal bila lengkap; selain itu kurva ideal dengan keterangan.
- [x] Test: jadwal lengkap, belum lengkap, dan minggu berjalan. Test kurva ideal yang ada tetap lolos.

## Verifikasi tiap tahap
- [ ] Backend: `npx tsc --noEmit -p .` dan `npm test -- --runInBand`.
- [ ] Frontend: `npx tsc --noEmit -p .` dan `npx biome lint` pada file yang diubah.
- [ ] Tampilan dicek user di browser.
