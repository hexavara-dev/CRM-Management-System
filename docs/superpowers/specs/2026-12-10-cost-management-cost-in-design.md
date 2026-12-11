# Desain Cost Management — Tahap 6: Cost In (Pemasukan)

Lanjutan dari [termin](2026-12-10-cost-management-termin-design.md).
Sumber fitur: modul `cost_in` di `cbs_intern_team_1`.

## Konsep

- **Cost In**: pembayaran yang diterima dari pemberi kerja, dicatat dengan tanggal, keterangan, nominal, dan bukti.
- Pemasukan ditujukan ke kategori **Termin** atau **Adendum**. Nominalnya dibagi otomatis ke termin kategori itu yang
  belum lunas, berurutan dari termin paling awal (sama seperti CBS).
- Termin **lunas** bila total pemasukan yang masuk ke termin itu sudah sama dengan nominalnya.
- Pemasukan yang melebihi sisa tagihan kategori tersebut ditolak.

## Cakupan

Masuk tahap ini:
- Catat pemasukan dengan bukti file, lihat daftar dan detailnya, hapus untuk koreksi.
- Status per termin: diterima, sisa, dan Lunas / Sebagian / Belum dibayar — ditampilkan juga di halaman Termin.
- Ringkasan: nilai kontrak, total diterima, sisa tagihan, jumlah termin lunas.

Tidak masuk:
- Mengubah pemasukan yang sudah dicatat (koreksi dilakukan dengan hapus lalu catat ulang, agar pembagian ke termin tetap benar).
- Cost Out, approval, progress, dan laporan → tahap 7–9.

## Perbedaan dengan CBS

| CBS | CRM (tahap ini) | Alasan |
| --- | --- | --- |
| Satu pembayaran disimpan sebagai beberapa baris (satu per termin) dengan bukti yang sama | Satu pemasukan + rincian pembagian per termin | Bukti dan nominal pembayaran tidak tergandakan |
| `total_cost_in` dan `paid` disimpan di termin | Dihitung dari rincian pemasukan | Tidak bisa tidak sinkron |
| Tidak ada hapus | Hapus untuk koreksi (pembagian dan file bukti ikut terhapus) | Kesalahan input bisa diperbaiki |
| File bukti di folder umum | Disimpan per company (`uploads/<company>/cost/...`) dan hanya bisa dibuka company itu | Isolasi data |

## Data

`cost_ins`
- `id`, `project_id` → `cost_projects` (Restrict), `category` (`CostTerminCategory`), `transaction_date` (Date)
- `description` (255), `amount` Decimal(18,2) > 0
- `proof_file_name`, `proof_file_url`, `proof_file_type`
- `created_by_id` (SetNull), `created_at`

`cost_in_allocations`
- `cost_in_id` → `cost_ins` (Cascade), `termin_id` → `cost_termins` (Restrict), `amount` Decimal(18,2) > 0
- Unik `[cost_in_id, termin_id]`.

Aturan:
- Bukti wajib: PDF, JPG, PNG, atau WEBP, maksimal 10 MB.
- Tanggal transaksi tidak boleh di masa depan.
- Termin yang sudah menerima pemasukan tidak bisa dihapus, dan nominalnya tidak bisa diturunkan di bawah yang sudah
  diterima (409). Proyek yang punya pemasukan tidak bisa dihapus.

## Hak akses

| Aksi | Syarat |
| --- | --- |
| Lihat pemasukan | `cost.in.view` + bisa melihat proyeknya |
| Catat dan hapus pemasukan | `cost.in.create` |

Default: Admin Perusahaan dan Project Manager punya keduanya; Mandor tidak punya akses Cost In (sesuai tahap 1).
Bukti hanya bisa dibuka user company yang sama (aturan `/uploads` yang sudah ada).

## API

| Method | Path | Permission |
| --- | --- | --- |
| GET | `/api/cost/projects/:id/cost-in` | `cost.in.view` |
| POST | `/api/cost/projects/:id/cost-in` (multipart: `category`, `transactionDate`, `description`, `amount`, `proof`) | `cost.in.create` |
| DELETE | `/api/cost/projects/:id/cost-in/:costInId` | `cost.in.create` |

GET mengembalikan daftar pemasukan (beserta pembagian ke termin), status setiap termin, dan ringkasan.
Halaman Termin (tahap 5) menambahkan kolom diterima dan status dari data yang sama.

## Tampilan

Halaman **Cost In** di `/cost/projects/[id]/cost-in`, dibuka dari tombol di detail proyek.

- Kartu ringkasan: nilai kontrak, total diterima, sisa tagihan, termin lunas (x dari y).
- Tabel status termin: Termin, Nominal, Diterima, Sisa, Status (badge).
- Tabel pemasukan: Tanggal, Kategori, Keterangan, Nominal, Masuk ke (daftar termin), Bukti (tautan), Aksi hapus.
- Dialog **Catat Pemasukan**: kategori, tanggal, keterangan, nominal (dengan sisa tagihan kategori dan pratinjau pembagian
  ke termin), dan file bukti.
- Keadaan: loading, kosong (ajakan membuat termin dulu bila belum ada), error, dan tanpa akses.
