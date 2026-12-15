# Desain Cost Management — Tahap 3: Proyek Konstruksi

Lanjutan dari [fondasi](2026-12-09-cost-management-foundation-design.md) dan [master data](2026-12-09-cost-management-master-data-design.md).
Sumber fitur: modul `projects`, `project_members`, dan `project_cbs` di `cbs_intern_team_1`.

## Cakupan

Masuk tahap ini:
- Proyek konstruksi per company: tambah, ubah, hapus, daftar, detail.
- Anggota proyek (Project Manager dan Mandor yang ditugaskan).
- Pemilihan kategori CBS per proyek (dari master data tahap 2).

Tidak masuk (tahap berikutnya):
- Termin saat membuat proyek (CBS membuatnya bersamaan) → tahap 5. Flag `isTerminByProgress` sudah disimpan sekarang.
- Progress proyek hanya ditampilkan (default 0); diisi oleh progress monitoring di tahap 7.
- Adendum, WBS, cost in/out, laporan.

## Perbedaan dengan CBS

| CBS | CRM (tahap ini) | Alasan |
| --- | --- | --- |
| Proyek dilihat hanya oleh pembuatnya | Dilihat per company; mandor hanya proyek tempat ia jadi anggota | Multi-tenant + peran |
| Tabel `projects` | Tabel `cost_projects` | `projects` sudah dipakai CRM (proyek properti) |
| Anggota proyek tidak punya endpoint | Endpoint atur anggota | Dibutuhkan agar mandor bisa diberi akses |
| Soft delete | Hapus permanen, anggota dan pilihan CBS ikut terhapus | Belum ada data turunan; tahap 4+ akan membatasi hapus bila sudah ada RAB/biaya |

## Data

`CostProjectStatus`: `ONGOING`, `FINISH`, `CLOSED`, `MAINTENANCE`, `CANCELED`, `HOLD`
(label: Berjalan, Selesai, Ditutup, Pemeliharaan, Dibatalkan, Ditahan).

`cost_projects`
- `id`, `company_id`, `name` (150, unik per company), `description` (Text, opsional), `location` (255, opsional)
- `budget` Decimal(18,2) ≥ 0, `start_date` dan `end_date` (Date, akhir ≥ mulai)
- `status` default `ONGOING`, `is_termin_by_progress` default false, `progress` Decimal(5,2) default 0
- `created_by_id` → user (SetNull), `created_at`, `updated_at`

`cost_project_members`: `project_id` (Cascade), `user_id` (Cascade), `assigned_by_id` (SetNull), `assigned_at`; unik `[project_id, user_id]`.

`cost_project_categories`: `project_id` (Cascade), `category_id` → `cost_categories` (Restrict), `selected_by_id` (SetNull),
`selected_at`; unik `[project_id, category_id]`. Kategori yang sudah dipilih proyek tidak bisa dihapus dari master (409), cukup dinonaktifkan.

## Hak akses

| Aksi | Syarat |
| --- | --- |
| Lihat semua proyek company | `cost.projects.manage` (Admin Perusahaan, Project Manager) |
| Lihat proyek | `cost.projects.view` dan menjadi anggota (Mandor) |
| Tambah, ubah, hapus, atur anggota, atur CBS | `cost.projects.manage` |

Proyek yang tidak boleh dilihat dianggap tidak ada (404), sama seperti company lain.

Anggota hanya boleh user aktif di company yang sama dengan role Project Manager atau Mandor.
Kategori CBS yang dipilih harus milik company yang sama dan aktif (yang sudah terpilih lalu dinonaktifkan tetap boleh dipertahankan).

## API

| Method | Path | Permission |
| --- | --- | --- |
| GET | `/api/cost/projects?search&status&page&limit` | `cost.projects.view` |
| POST | `/api/cost/projects` | `cost.projects.manage` |
| GET | `/api/cost/projects/member-options` | `cost.projects.manage` |
| GET | `/api/cost/projects/:id` | `cost.projects.view` |
| PUT | `/api/cost/projects/:id` | `cost.projects.manage` |
| DELETE | `/api/cost/projects/:id` | `cost.projects.manage` |
| PUT | `/api/cost/projects/:id/members` body `{ userIds: string[] }` | `cost.projects.manage` |
| PUT | `/api/cost/projects/:id/categories` body `{ categoryIds: string[] }` | `cost.projects.manage` |

Daftar mengembalikan `{ data, meta }` seperti master data, plus `summary` (jumlah per status dan total anggaran sesuai akses).
Detail mengembalikan proyek beserta `members` dan `categories`. Atur anggota/CBS mengganti seluruh daftar dalam satu transaksi.

## Tampilan

Menu **Cost Management → Proyek Konstruksi** (`/cost/projects`, `cost.projects.view`).

- **Daftar:** kartu ringkasan (berjalan, selesai, total anggaran), pencarian, filter status, tabel (nama, lokasi, periode,
  anggaran, progress, status), pagination. Tombol **Tambah Proyek** untuk `cost.projects.manage`.
- **Dialog tambah/ubah:** nama, lokasi, deskripsi, anggaran, tanggal mulai/selesai, status (saat ubah), termin berdasarkan progress.
- **Detail** (`/cost/projects/[id]`): informasi proyek, bagian **Anggota** dan **Kategori CBS** dengan dialog pilih (checkbox),
  tombol ubah/hapus. Mandor melihat tanpa tombol kelola.

Semua keadaan ditangani: loading (skeleton), kosong, error, dan tanpa akses (kembali ke `/cost`).
