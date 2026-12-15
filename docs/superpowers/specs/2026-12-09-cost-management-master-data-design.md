# Cost Management — Tahap 2: Master Data — Design

Tanggal: 2026-12-09
Status: rancangan, belum dikerjakan
Branch: `feat/cost-management-master-data` (dari `feat/cost-management-foundation`)
Bergantung pada: [Tahap 1 — Fondasi Role & Permission](2026-12-09-cost-management-foundation-design.md)

## Tujuan
Membawa tiga master data CBS ke CRM, terisolasi per company:
1. **Kategori CBS** (Cost Breakdown Structure): kategori biaya, misalnya Material, Upah, Alat.
2. **Vendor**: pemasok atau subkontraktor.
3. **Deskripsi Item Biaya**: daftar nama item untuk isian cepat saat mencatat pengeluaran.

Ketiganya dipakai modul berikutnya: pemilihan CBS per proyek (tahap 3), RAB (tahap 4), dan Cost Control (tahap 7).

## Kondisi di CBS (acuan)
| Data | Kolom | Fitur | Catatan |
| --- | --- | --- | --- |
| `cbs_categories` | `name` (unik), `cost_type` (`Per Item` / `Borongan`), `description`, `created_by` | daftar, tambah, ubah | soft delete, global |
| `vendors` | `name`, `contact_person`, `phone`, `email`, `address` | daftar, cari, tambah | soft delete, global |
| `cost_items_description` | `description` (unik) | daftar, tambah | global |

## Keputusan
1. **Per company.** Semua tabel punya `company_id`. Nama/deskripsi unik **per company**, bukan global.
2. **Status Aktif/Nonaktif** menggantikan soft delete, mengikuti pola CRM (Konfigurasi Fasilitas, Bank Pembiayaan). Data nonaktif
   tidak muncul sebagai pilihan di modul lain, tapi tetap tampil di master dan di data lama yang memakainya.
3. **Hapus** hanya untuk data yang belum dipakai. Di tahap 2 belum ada yang memakai, jadi semua bisa dihapus; aturan "masih
   dipakai" ditambahkan di tahap yang mulai mereferensikannya.
4. **Tipe biaya** kategori: `PER_ITEM` (label "Per Item") atau `BORONGAN` (label "Borongan"), sama dengan CBS.
5. **Pencatat**: kategori menyimpan `created_by_id` seperti CBS. Vendor dan deskripsi tidak (sama dengan CBS).
6. **Permission**: `cost.master.view` untuk melihat, `cost.master.manage` untuk tambah/ubah/hapus. Dengan permission bawaan
   tahap 1: Admin Perusahaan dan Project Manager bisa mengelola; Mandor hanya melihat; Sales tidak punya akses.
7. **Data awal**: company tidak mendapat data bawaan. Admin mengisi sendiri.

## Data (Prisma, tabel baru)

```prisma
enum CostCategoryType {
  PER_ITEM
  BORONGAN
}

model CostCategory {          // cost_categories
  id, tenantId (company_id), name VarChar(100), costType CostCategoryType,
  description Text?, isActive Boolean @default(true), createdById String? (user, SetNull),
  createdAt, updatedAt
  @@unique([tenantId, name])  @@index([tenantId, isActive])
}

model CostVendor {            // cost_vendors
  id, tenantId, name VarChar(150), contactPerson VarChar(150)?, phone VarChar(30)?,
  email VarChar(255)?, address Text?, isActive, createdAt, updatedAt
  @@unique([tenantId, name])  @@index([tenantId, isActive])
}

model CostItemDescription {   // cost_item_descriptions
  id, tenantId, description VarChar(191), isActive, createdAt, updatedAt
  @@unique([tenantId, description])  @@index([tenantId, isActive])
}
```

Semua relasi ke `company` dengan `onDelete: Cascade`.

## API
Semua di bawah `/api/cost/master`, sehingga lolos penjaga akses tahap 1 untuk Project Manager dan Mandor.

| Method | Path | Permission |
| --- | --- | --- |
| GET | `/api/cost/master/categories` | `cost.master.view` |
| POST | `/api/cost/master/categories` | `cost.master.manage` |
| PUT | `/api/cost/master/categories/:id` | `cost.master.manage` |
| DELETE | `/api/cost/master/categories/:id` | `cost.master.manage` |
| … | `/api/cost/master/vendors[/:id]` | sama |
| … | `/api/cost/master/item-descriptions[/:id]` | sama |

Query daftar: `search`, `isActive` (`true`/`false`), `page`, `limit` (maks 100); khusus kategori juga `costType`.
Respons daftar: `{ data, meta: { total, page, limit, totalPages } }`.

Validasi (backend, juga di form):
- Kategori: `name` 1–100 wajib, `costType` wajib, `description` maks 1000.
- Vendor: `name` 1–150 wajib, `contactPerson` maks 150, `phone` format telepon (6–30: angka, spasi, `+`, `-`, kurung),
  `email` valid, `address` maks 1000.
- Deskripsi item: `description` 1–191 wajib.
- Nama/deskripsi duplikat dalam company → 409.

## Tampilan
Menu **Cost Management → Master Data** (`/cost/master`), tampil untuk user dengan `cost.master.view`.

Halaman mengikuti pola halaman konfigurasi CRM (`PageHeader`, `PageIntro`, kartu putih, `TablePagination`):
- Tiga tab: **Kategori CBS**, **Vendor**, **Deskripsi Item Biaya**.
- Toolbar per tab: pencarian, filter status (dan tipe biaya untuk kategori), tombol **Tambah** (hanya dengan `cost.master.manage`).
- Tabel: kolom sesuai data, status Aktif/Nonaktif, aksi ubah dan hapus (hanya dengan `cost.master.manage`).
- Dialog tambah/ubah dengan validasi; hapus dengan konfirmasi.
- Status memuat, kosong, gagal, dan tidak ada hasil pencarian.

## Yang tidak dikerjakan
- Proyek konstruksi dan pemilihan CBS per proyek (tahap 3).
- Impor data CBS lama.

## Kriteria selesai
- Admin Perusahaan dan Project Manager bisa melihat dan mengelola ketiga master; Mandor hanya melihat; Sales tidak melihat menu
  dan API membalas 403.
- Data company lain tidak terlihat dan tidak bisa diubah.
- Duplikat ditolak per company; company lain boleh memakai nama yang sama.
- Test, build, lint, dan type check lulus; uji API dan browser untuk Admin Perusahaan, Project Manager, dan Mandor.
