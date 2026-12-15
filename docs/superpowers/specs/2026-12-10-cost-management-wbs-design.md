# Desain Cost Management — Tahap 4: WBS & RAB

Lanjutan dari [proyek konstruksi](2026-12-10-cost-management-projects-design.md).
Sumber fitur: modul `wbs` dan `wbs_cost` di `cbs_intern_team_1`.

## Konsep

- **WBS** (Work Breakdown Structure): pohon pekerjaan proyek, misalnya `1 Pekerjaan Persiapan` → `1.1 Pembersihan Lahan`.
- **RAB** (Rencana Anggaran Biaya): biaya setiap pekerjaan paling bawah (*leaf*), dirinci per kategori CBS yang dipilih proyek di tahap 3.
- Biaya leaf per kategori:
  - Per Item: harga satuan × volume.
  - Borongan: nilai borongan (tidak dikali volume).
- Total induk = jumlah total anak-anaknya. Total RAB proyek = jumlah semua leaf.

## Cakupan

Masuk tahap ini:
- Tambah pekerjaan utama atau sub-pekerjaan, ubah, hapus (ikut anak-anaknya), dan geser urutan naik/turun.
- Isi biaya per kategori CBS pada leaf.
- Ringkasan: total RAB, anggaran proyek, selisih, dan total per kategori CBS.

Tidak masuk:
- Fitur **kelompok unit rumah** di CBS (satuan `group` yang otomatis membuat N anak "Rumah-1..N" dengan biaya dibagi rata).
  Biayanya tidak dirinci per kategori CBS, sehingga tidak cocok dengan RAB per kategori. Bisa ditambahkan nanti jika dibutuhkan.
- Termin dan alokasi volume → tahap 5. Realisasi biaya → tahap 6–8.

## Perbedaan dengan CBS

| CBS | CRM (tahap ini) | Alasan |
| --- | --- | --- |
| Kode WBS diketik user lalu dirapikan ulang setelah hapus | Kode dibuat otomatis dari urutan (`1`, `1.2`, `1.2.3`) | Tidak ada kode bentrok atau loncat |
| Total biaya disimpan di setiap baris dan dirambatkan ke induk | Total dihitung saat dibaca dari biaya leaf | Tidak ada total yang tidak sinkron |
| Volume bilangan bulat | Volume desimal (3 angka di belakang koma) | Volume konstruksi sering pecahan (m³, m²) |
| Kategori dicari berdasarkan nama | Berdasarkan id, dan harus termasuk kategori CBS proyek | Aman multi-tenant |
| Soft delete | Hapus permanen | Belum ada data turunan (termin/biaya) |

## Data

`cost_wbs_items`
- `id`, `project_id` → `cost_projects` (Cascade), `parent_id` → `cost_wbs_items` (Cascade, null untuk pekerjaan utama)
- `description` (500), `volume` Decimal(18,3) default 0, `unit` (20, opsional), `sort_order` (Int, urutan di antara saudara)
- `created_by_id` (SetNull), `created_at`, `updated_at`
- Leaf = baris tanpa anak. Kedalaman maksimal 5 tingkat.

`cost_wbs_costs`
- `wbs_item_id` → `cost_wbs_items` (Cascade), `category_id` → `cost_categories` (Restrict), `unit_cost` Decimal(18,2) ≥ 0
- Unik `[wbs_item_id, category_id]`.

Aturan:
- Hanya leaf yang punya biaya. Menambah sub-pekerjaan pada leaf menghapus biaya dan volume leaf itu (UI meminta konfirmasi).
- Kategori biaya harus termasuk kategori CBS proyek. Kategori yang sudah dipakai di RAB tidak bisa dilepas dari proyek (409).
- Proyek yang sudah punya WBS tidak bisa dihapus (409), sesuai catatan tahap 3.

## Hak akses

| Aksi | Syarat |
| --- | --- |
| Lihat WBS & RAB | `cost.planning.view` + bisa melihat proyeknya (Mandor hanya proyek tempat ia anggota) |
| Ubah WBS & RAB | `cost.planning.manage` (Admin Perusahaan, Project Manager) |

## API

| Method | Path | Permission |
| --- | --- | --- |
| GET | `/api/cost/projects/:id/wbs` | `cost.planning.view` |
| POST | `/api/cost/projects/:id/wbs` body `{ parentId?, description, volume?, unit?, costs? }` | `cost.planning.manage` |
| PUT | `/api/cost/projects/:id/wbs/:itemId` body `{ description?, volume?, unit?, costs? }` | `cost.planning.manage` |
| DELETE | `/api/cost/projects/:id/wbs/:itemId` | `cost.planning.manage` |
| POST | `/api/cost/projects/:id/wbs/:itemId/move` body `{ direction: "up" \| "down" }` | `cost.planning.manage` |

`costs` = `[{ categoryId, unitCost }]`, menggantikan seluruh biaya leaf. GET mengembalikan pohon lengkap (kode, level, leaf,
biaya per kategori, total per baris) beserta ringkasan dan daftar kategori CBS proyek.

## Tampilan

Halaman **WBS & RAB** di `/cost/projects/[id]/wbs`, dibuka dari tombol di detail proyek.

- Kartu ringkasan: total RAB, anggaran proyek, selisih (merah bila RAB melebihi anggaran).
- Tabel pohon: Kode | Uraian Pekerjaan | Volume | Satuan | satu kolom per kategori CBS | Total. Baris induk tebal dan bisa diciutkan.
- Aksi per baris (pengelola): tambah sub-pekerjaan, ubah, naik/turun, hapus. Tombol **Tambah Pekerjaan Utama** di atas tabel.
- Dialog pekerjaan: uraian, volume, satuan, dan (untuk leaf) harga per kategori CBS dengan pratinjau total.
- Total per kategori CBS di baris paling bawah tabel.
- Keadaan: loading, kosong (ajakan memilih kategori CBS dulu bila belum ada), error, dan tanpa akses.
