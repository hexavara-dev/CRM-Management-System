# Desain Cost Management — Tahap 7: Cost Control (Pengeluaran + Persetujuan)

Lanjutan dari [cost in](2026-12-10-cost-management-cost-in-design.md).
Sumber fitur: modul `cost_records`, `cost_items`, dan `vendor` di `cbs_intern_team_1`.

## Konsep

- **Pengeluaran (Cost Out)**: biaya yang dibayarkan untuk satu pekerjaan WBS, diajukan dengan nota, vendor, tanggal, dan
  rincian item. Setiap item punya kategori CBS, keterangan, harga satuan, dan jumlah; total dihitung server.
- Pengeluaran **harus disetujui** sebelum dihitung sebagai biaya aktual.
- Status: **Menunggu** → (opsional) **Diproses** → **Disetujui** atau **Ditolak**.
  - Diproses: penyetuju menandai sedang memeriksa/menyiapkan pembayaran.
  - Disetujui: wajib melampirkan bukti pembayaran; tercatat siapa dan kapan.
  - Ditolak: wajib alasan.
- Menu **Persetujuan Biaya** menampilkan antrean pengeluaran yang menunggu dari semua proyek yang bisa dilihat penyetuju.

## Cakupan

Masuk tahap ini:
- Ajukan pengeluaran (nota wajib), lihat daftar dan detail, hapus pengajuan sendiri selama masih Menunggu.
- Proses, setujui (dengan bukti pembayaran), dan tolak (dengan alasan).
- Ringkasan per proyek: RAB, pengeluaran disetujui, menunggu persetujuan, dan sisa anggaran.
- Halaman Persetujuan Biaya lintas proyek.

Tidak masuk:
- Mengubah pengajuan (koreksi: hapus selagi Menunggu lalu ajukan ulang; yang ditolak diajukan ulang sebagai pengajuan baru).
- Laporan biaya per WBS/kategori dan perbandingan RAB vs aktual → tahap 9. Progress → tahap 8.

## Perbedaan dengan CBS

| CBS | CRM (tahap ini) | Alasan |
| --- | --- | --- |
| Status jadi "onproses" otomatis lewat endpoint saat detail dibuka | Tombol **Proses** eksplisit | Membuka detail tidak mengubah data |
| Approve/reject tanpa cek role, record dari proyek mana pun | `cost.out.approve` + proyek yang bisa dilihat | Isolasi company dan anggota |
| Total dikirim browser | Total dihitung server dari item | Tidak bisa dimanipulasi |
| Tidak ada hapus | Pengaju menghapus selagi Menunggu (nota ikut terhapus) | Kesalahan input bisa diperbaiki |
| Vendor dan kategori bebas | Vendor aktif company; kategori harus terpilih di proyek; WBS harus pekerjaan paling bawah | Data konsisten dengan RAB |
| File di folder umum | Per company (`uploads/<company>/cost/...`) | Isolasi data |

## Data

`cost_outs`
- `id`, `project_id` → `cost_projects` (Cascade, penjagaan di use case), `wbs_item_id` → `cost_wbs_items` (Cascade, penjagaan di use case)
- `vendor_id` → `cost_vendors` (Cascade, penjagaan di use case), `activity_name` (150), `transaction_date` (Date), `total_amount` Decimal(18,2)
- `status` enum `CostOutStatus { PENDING, IN_REVIEW, APPROVED, REJECTED }`
- `nota_file_name/url/type`, `payment_proof_file_name/url/type` (null sampai disetujui)
- `submitted_by_id`, `reviewed_by_id`, `reviewed_at`, `rejection_reason` (Text), `created_at`, `updated_at`

`cost_out_items`
- `cost_out_id` → `cost_outs` (Cascade), `category_id` → `cost_categories` (Cascade, penjagaan di use case)
- `description` (191), `unit_cost` Decimal(18,2), `quantity` Decimal(18,3), `total` Decimal(18,2)

Aturan:
- 1–100 item; harga satuan ≥ 0, jumlah > 0; total pengeluaran > 0.
- Nota dan bukti pembayaran: PDF, JPG, PNG, atau WEBP, maksimal 10 MB. Tanggal transaksi tidak boleh di masa depan.
- Pengeluaran yang melebihi sisa anggaran **tidak ditolak**, tetapi diberi tanda peringatan di form dan detail.
- Hanya Menunggu/Diproses yang bisa disetujui atau ditolak; hanya Menunggu yang bisa diproses atau dihapus.
- Penjagaan data lain (409): pekerjaan WBS, vendor, dan kategori CBS proyek yang dipakai pengeluaran tidak bisa dihapus;
  proyek dengan pengeluaran tidak bisa dihapus; WBS yang sudah punya pengeluaran tidak bisa diberi sub-pekerjaan.

## Hak akses

| Aksi | Syarat |
| --- | --- |
| Lihat pengeluaran proyek | `cost.out.view` + bisa melihat proyeknya |
| Ajukan pengeluaran | `cost.out.create` + bisa melihat proyeknya |
| Hapus pengajuan | pengaju sendiri, status Menunggu |
| Proses, setujui, tolak; menu Persetujuan Biaya | `cost.out.approve` + bisa melihat proyeknya |

Default dari tahap 1: Admin Perusahaan dan Project Manager punya semuanya; Mandor bisa melihat dan mengajukan di proyek tempat
ia menjadi anggota, tanpa menyetujui. Penyetuju boleh menyetujui pengajuannya sendiri (sama seperti CBS); bila perlu
pemisahan tugas, bisa ditambahkan nanti.

## API

| Method | Path | Permission |
| --- | --- | --- |
| GET | `/api/cost/projects/:id/cost-out` (filter `status`) | `cost.out.view` |
| GET | `/api/cost/projects/:id/cost-out/options` (pekerjaan WBS, vendor aktif, kategori proyek, deskripsi item) | `cost.out.create` |
| POST | `/api/cost/projects/:id/cost-out` (multipart: field + `items` JSON + `nota`) | `cost.out.create` |
| GET | `/api/cost/projects/:id/cost-out/:costOutId` | `cost.out.view` |
| DELETE | `/api/cost/projects/:id/cost-out/:costOutId` | `cost.out.create` (pengaju) |
| POST | `/api/cost/projects/:id/cost-out/:costOutId/process` | `cost.out.approve` |
| POST | `/api/cost/projects/:id/cost-out/:costOutId/approve` (multipart `paymentProof`) | `cost.out.approve` |
| POST | `/api/cost/projects/:id/cost-out/:costOutId/reject` (`reason`) | `cost.out.approve` |
| GET | `/api/cost/approvals` (antrean Menunggu/Diproses lintas proyek) | `cost.out.approve` |

## Tampilan

- Tombol **Cost Control** di detail proyek → `/cost/projects/[id]/cost-out`:
  - Kartu: RAB, disetujui, menunggu persetujuan, sisa anggaran (merah bila minus).
  - Filter status; tabel Tanggal, Kegiatan, Pekerjaan WBS, Vendor, Total, Status, Pengaju.
  - Dialog **Ajukan Pengeluaran**: pekerjaan WBS, vendor, kegiatan, tanggal, rincian item (tambah/hapus baris, total
    berjalan, saran deskripsi), nota; peringatan bila melebihi sisa anggaran.
  - Detail pengeluaran (dialog): data, item, nota, bukti pembayaran, riwayat (pengaju, penyetuju, alasan tolak),
    dan tombol Proses / Setujui / Tolak / Hapus sesuai hak dan status.
- Menu sidebar **Persetujuan Biaya** (`/cost/approvals`) untuk `cost.out.approve`: antrean dari semua proyek dengan
  tautan ke detail.
- Keadaan: loading, kosong (ajakan menyusun WBS bila belum ada pekerjaan), error, dan tanpa akses.
