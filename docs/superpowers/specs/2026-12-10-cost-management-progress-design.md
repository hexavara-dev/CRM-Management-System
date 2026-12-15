# Desain Cost Management — Tahap 8: Progress Monitoring (Progres + Kurva S + Foto)

Lanjutan dari [cost control](2026-12-10-cost-management-cost-out-design.md).
Sumber fitur: modul `progress` dan grafik kurva S di `cbs_intern_team_1`.

## Konsep

- **Laporan progres**: volume pekerjaan yang diselesaikan pada satu tanggal untuk satu pekerjaan WBS paling bawah,
  dengan keterangan dan foto lapangan. Setiap laporan adalah penambahan (bukan total), sehingga riwayatnya lengkap.
- **Progres pekerjaan** = total volume dilaporkan ÷ volume pekerjaan (maksimal 100%).
- **Progres proyek** = rata-rata progres pekerjaan dibobot nilai RAB-nya. Bila RAB masih 0, dibobot rata.
  Nilai ini disimpan ke kolom `progress` proyek yang sudah tampil di daftar dan detail proyek.
- **Realisasi per termin**: volume dilaporkan setiap pekerjaan diisikan ke alokasi termin berurutan (Termin 1 dulu,
  dst.), sama seperti CBS. Hasilnya per termin: nilai rencana pekerjaan vs nilai yang sudah dikerjakan (%).
  Untuk proyek berbasis progress, termin ditandai **Siap ditagih** bila progres proyek ≥ persentase termin.
- **Kurva S** per minggu dari tanggal mulai sampai selesai proyek:
  - Rencana: kurva S ideal (0% → 100%) sepanjang jadwal proyek, diberi label "rencana ideal".
  - Aktual: progres proyek kumulatif dihitung dari tanggal laporan sebenarnya, sampai hari ini.

## Cakupan

Masuk tahap ini:
- Catat laporan progres dengan 1–5 foto, lihat riwayat dan fotonya, hapus laporan untuk koreksi.
- Tabel progres per pekerjaan WBS, ringkasan proyek, realisasi per termin, dan kurva S.
- Progres proyek tersimpan dan tampil di daftar/detail proyek.

Tidak masuk:
- Mengubah laporan (koreksi: hapus lalu catat ulang).
- Laporan biaya (RAB vs aktual) → tahap 9.

## Perbedaan dengan CBS

| CBS | CRM (tahap ini) | Alasan |
| --- | --- | --- |
| Satu baris progres per alokasi termin yang ditimpa, foto ditumpuk | Satu laporan per kejadian + foto sendiri; pembagian ke termin dihitung saat dibaca | Riwayat lengkap dan bisa dikoreksi |
| Progres proyek ditimpa dengan % satu pekerjaan saja | Rata-rata seluruh pekerjaan dibobot RAB | Angka progres proyek benar |
| Volume aktual integer, boleh melebihi rencana | Decimal(18,3), total tidak boleh melebihi volume pekerjaan | Konsisten dengan WBS |
| Kurva aktual berupa garis lurus rekaan | Dari tanggal laporan sebenarnya | Data nyata |
| Tidak ada cek role/proyek | `cost.progress.*` + proyek yang bisa dilihat | Isolasi company dan anggota |
| Satu foto per laporan di folder umum | 1–5 foto per laporan, per company | Isolasi data |

## Data

`cost_progress_reports`
- `id`, `project_id` → `cost_projects` (Cascade), `wbs_item_id` → `cost_wbs_items` (Cascade, penjagaan di use case)
- `report_date` (Date), `volume` Decimal(18,3) > 0, `description` (500)
- `reported_by_id` (SetNull), `created_at`

`cost_progress_photos`
- `report_id` → `cost_progress_reports` (Cascade), `file_name`, `file_url`, `file_type`, `sort_order`

Aturan:
- Pekerjaan harus paling bawah dengan volume > 0. Total volume dilaporkan tidak boleh melebihi volume pekerjaan.
- Tanggal laporan tidak boleh di masa depan dan tidak sebelum tanggal mulai proyek.
- Foto: JPG, PNG, atau WEBP, 1–5 file, masing-masing maksimal 10 MB.
- Penjagaan data lain: pekerjaan WBS yang sudah punya laporan tidak bisa dihapus atau diberi sub-pekerjaan (409), dan
  volumenya tidak bisa diturunkan di bawah volume yang sudah dilaporkan (400).
- Setiap catat/hapus menghitung ulang `progress` proyek dalam transaksi yang sama.

## Hak akses

| Aksi | Syarat |
| --- | --- |
| Lihat progres | `cost.progress.view` + bisa melihat proyeknya |
| Catat progres | `cost.progress.create` + bisa melihat proyeknya |
| Hapus laporan | pelapor sendiri, atau pengelola proyek (`cost.projects.manage`) |

Default dari tahap 1: Admin Perusahaan dan Project Manager punya keduanya; Mandor bisa melihat dan mencatat di proyek
tempat ia menjadi anggota.

## API

| Method | Path | Permission |
| --- | --- | --- |
| GET | `/api/cost/projects/:id/progress` (ringkasan, per pekerjaan, per termin, kurva S) | `cost.progress.view` |
| GET | `/api/cost/projects/:id/progress/reports` (riwayat + foto) | `cost.progress.view` |
| POST | `/api/cost/projects/:id/progress/reports` (multipart: field + `photos`) | `cost.progress.create` |
| DELETE | `/api/cost/projects/:id/progress/reports/:reportId` | `cost.progress.create` (pelapor/pengelola) |

## Tampilan

Tombol **Progress** di detail proyek → `/cost/projects/[id]/progress`:
- Kartu: progres aktual, progres rencana hari ini, selisih (hijau/merah), laporan terakhir.
- Kurva S (ApexCharts, sudah dipakai di dashboard): garis rencana ideal dan aktual per minggu.
- Tabel per pekerjaan: kode, pekerjaan, volume, dikerjakan, sisa, progres (bar).
- Tabel per termin: nilai rencana, nilai dikerjakan, % — dan badge Siap ditagih untuk proyek berbasis progress.
- Riwayat laporan: tanggal, pekerjaan, volume, keterangan, pelapor, foto (thumbnail, buka di tab baru), hapus.
- Dialog **Catat Progress**: pekerjaan (dengan sisa volume), tanggal, volume, keterangan, foto (pratinjau).
- Keadaan: loading, kosong (ajakan menyusun WBS bila belum ada pekerjaan), error, dan tanpa akses.
