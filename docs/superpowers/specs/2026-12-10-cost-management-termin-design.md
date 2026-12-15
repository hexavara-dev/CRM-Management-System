# Desain Cost Management — Tahap 5: Termin & Alokasi Volume

Lanjutan dari [WBS & RAB](2026-12-10-cost-management-wbs-design.md).
Sumber fitur: modul `termin` dan `termin_allocations` di `cbs_intern_team_1`.

## Konsep

- **Termin**: jadwal penagihan proyek ke pemberi kerja. Setiap termin punya nominal tagihan dan, bila proyek memakai
  "termin berdasarkan progress", persentase progress saat termin boleh ditagih.
- **Adendum**: tambahan nilai kontrak, dicatat seperti termin dengan kategori Adendum.
- **Alokasi volume**: rencana berapa volume setiap pekerjaan WBS (leaf) yang diselesaikan pada termin tertentu.
  Total alokasi sebuah pekerjaan di semua termin tidak boleh melebihi volumenya.
- Nilai rencana pekerjaan sebuah termin = jumlah (volume dialokasikan ÷ volume pekerjaan × total RAB pekerjaan).

## Cakupan

Masuk tahap ini:
- Tambah, ubah, hapus termin dan adendum per proyek.
- Atur alokasi volume pekerjaan per termin.
- Ringkasan: total nominal termin, total adendum, nilai kontrak (anggaran + adendum), volume yang belum dialokasikan.

Tidak masuk:
- Status lunas dan total pemasukan per termin → tahap 6 (Cost In), dihitung dari pemasukan yang dicatat.
- Progress aktual → tahap 7.

## Perbedaan dengan CBS

| CBS | CRM (tahap ini) | Alasan |
| --- | --- | --- |
| Termin dibuat bersamaan saat membuat proyek | Dikelola di halaman Termin proyek | Proyek sudah ada sejak tahap 3 |
| Nomor urut diketik user | Nomor dibuat otomatis per kategori (Termin 1, 2…; Adendum 1, 2…) | Tidak ada nomor ganda atau loncat |
| Kolom `paid` dan `total_cost_in` disimpan di termin | Dihitung dari Cost In di tahap 6 | Tidak ada data ganda |
| Persentase bilangan bulat | Desimal 2 angka, wajib naik bertahap, maksimal 100 | Sesuai progress proyek |
| Volume alokasi bilangan bulat | Desimal 3 angka, sama dengan volume WBS | Konsisten dengan tahap 4 |

## Data

`CostTerminCategory`: `TERMIN`, `ADENDUM`.

`cost_termins`
- `id`, `project_id` → `cost_projects` (Cascade), `category`, `sequence` (Int, urutan dalam kategori)
- `description` (255, opsional), `nominal` Decimal(18,2) ≥ 0, `progress_percent` Decimal(5,2) (opsional)
- `created_by_id` (SetNull), `created_at`, `updated_at`

`cost_termin_allocations`
- `termin_id` → `cost_termins` (Cascade), `wbs_item_id` → `cost_wbs_items` (Cascade), `volume` Decimal(18,3) > 0
- Unik `[termin_id, wbs_item_id]`.

Aturan:
- Proyek "termin berdasarkan progress": termin kategori Termin wajib punya persentase 0–100 yang lebih besar dari termin
  sebelumnya. Proyek tanpa progress: persentase tidak diisi. Adendum tidak memakai persentase.
- Hapus termin menghapus alokasinya; nomor termin setelahnya bergeser otomatis.
- Alokasi hanya untuk pekerjaan leaf milik proyek yang sama dengan volume > 0.
- Tahap 4 disesuaikan: volume pekerjaan tidak boleh diturunkan di bawah total alokasinya, dan pekerjaan yang sudah
  dialokasikan tidak bisa diberi sub-pekerjaan (409). Menghapus pekerjaan ikut menghapus alokasinya.
- Total nominal termin yang berbeda dari nilai kontrak hanya ditampilkan sebagai peringatan, tidak ditolak.

## Hak akses

Sama dengan WBS & RAB: lihat `cost.planning.view` (Mandor hanya proyek tempat ia anggota), ubah `cost.planning.manage`.

## API

| Method | Path | Permission |
| --- | --- | --- |
| GET | `/api/cost/projects/:id/termins` | `cost.planning.view` |
| POST | `/api/cost/projects/:id/termins` body `{ category, description?, nominal, progressPercent? }` | `cost.planning.manage` |
| PUT | `/api/cost/projects/:id/termins/:terminId` body `{ description?, nominal?, progressPercent? }` | `cost.planning.manage` |
| DELETE | `/api/cost/projects/:id/termins/:terminId` | `cost.planning.manage` |
| PUT | `/api/cost/projects/:id/termins/:terminId/allocations` body `{ allocations: [{ wbsItemId, volume }] }` | `cost.planning.manage` |

GET mengembalikan termin (nomor, label, nominal, persentase, nilai rencana pekerjaan, alokasi), daftar pekerjaan leaf
(kode, uraian, volume, satuan, total RAB, sudah dialokasikan, sisa), dan ringkasan.

## Tampilan

Halaman **Termin** di `/cost/projects/[id]/termin`, dibuka dari tombol di detail proyek (di samping WBS & RAB).

- Kartu ringkasan: nilai kontrak, total nominal termin (peringatan bila tidak sama dengan nilai kontrak), total adendum,
  dan volume pekerjaan yang belum dialokasikan.
- Tabel termin: No, Kategori, Keterangan, Persentase progress (bila dipakai), Nominal, Nilai rencana pekerjaan, Aksi.
- Tabel alokasi: baris pekerjaan leaf, kolom per termin, ditambah Sisa volume. Tombol **Atur Alokasi** per termin membuka
  dialog berisi daftar pekerjaan dengan input volume dan sisa yang tersedia.
- Keadaan: loading, kosong (ajakan menyusun WBS dulu bila belum ada pekerjaan), error, dan tanpa akses.
