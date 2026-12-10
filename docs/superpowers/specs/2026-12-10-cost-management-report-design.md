# Desain Cost Management — Tahap 9: Cost Report (RAB vs Biaya Aktual)

Lanjutan dari [progress monitoring](2026-12-10-cost-management-progress-design.md).
Sumber fitur: halaman `cost-report` (ringkasan, tabel CBS, tabel WBS, detail per pekerjaan) di `cbs_intern_team_1`.

## Konsep

- **RAB**: rencana biaya = volume × harga satuan per kategori CBS pada pekerjaan WBS paling bawah (tahap 4).
- **Biaya aktual**: total item pengeluaran (Cost Out) berstatus **APPROVED**.
- **Menunggu persetujuan**: total pengeluaran PENDING/IN_REVIEW, ditampilkan terpisah dan tidak dihitung sebagai aktual.
- **Sisa RAB** = RAB − aktual. **Pemakaian** = aktual ÷ RAB (%). Bila aktual > RAB, ditandai **Melebihi RAB**.
- **Cost In**: total pemasukan dari pemberi kerja (tahap 6), untuk membandingkan uang masuk vs keluar (arus kas).
- **Nilai kontrak** = budget proyek + total adendum.

## Cakupan

Masuk tahap ini (hanya baca, tanpa tabel baru):
- Kartu ringkasan: nilai kontrak, cost in, RAB, biaya aktual, sisa RAB, menunggu persetujuan, progres fisik.
- Grafik pemakaian RAB (aktual vs RAB) dan pemakaian dibanding progres fisik.
- Tab **Per Kategori CBS**: RAB, aktual, menunggu, sisa, pemakaian %.
- Tab **Per Pekerjaan WBS**: pohon WBS (induk dijumlahkan dari anak), RAB, aktual, sisa, pemakaian %, progres fisik.
- **Detail pekerjaan**: rincian per kategori dan daftar pengeluaran yang disetujui untuk satu pekerjaan.

Tidak masuk:
- Ekspor PDF/Excel.
- Laporan lintas proyek (bisa jadi tahap lanjutan).

## Perbedaan dengan CBS

| CBS | CRM (tahap ini) | Alasan |
| --- | --- | --- |
| Beberapa endpoint terpisah (summary, total RAP, cost in summary) digabung di frontend | Satu endpoint ringkasan + satu detail pekerjaan | Lebih sedikit request, angka konsisten |
| Per kategori dihitung dengan query per kategori | Agregasi sekali jalan | Efisien |
| Status pengeluaran yang dihitung tidak jelas | Hanya APPROVED dihitung aktual; pending tampil terpisah | Angka akuntabel |
| Tidak ada cek role/proyek | `cost.report.view` + proyek yang bisa dilihat | Isolasi company dan anggota |

## Hak akses

| Aksi | Syarat |
| --- | --- |
| Lihat cost report | `cost.report.view` + bisa melihat proyeknya |

Default dari tahap 1: Admin Perusahaan dan Project Manager punya; Mandor tidak.

## API

| Method | Path | Permission |
| --- | --- | --- |
| GET | `/api/cost/projects/:id/report` (ringkasan, per kategori, pohon WBS) | `cost.report.view` |
| GET | `/api/cost/projects/:id/report/wbs/:wbsItemId` (rincian kategori + pengeluaran disetujui) | `cost.report.view` |

Pekerjaan lintas proyek/company → 404.

## Tampilan

Tombol **Cost Report** di detail proyek → `/cost/projects/[id]/report`:
- Kartu ringkasan; sisa RAB merah bila negatif.
- Bar pemakaian RAB (aktual vs RAB, garis progres fisik sebagai pembanding).
- Tab Per Kategori CBS dan Per Pekerjaan WBS (baris induk tebal, baris leaf bisa diklik).
- Dialog detail pekerjaan: rincian kategori dan daftar pengeluaran (tanggal, kegiatan, vendor, total, link nota).
- Keadaan: loading, kosong (ajakan menyusun WBS & RAB), error, dan tanpa akses.
