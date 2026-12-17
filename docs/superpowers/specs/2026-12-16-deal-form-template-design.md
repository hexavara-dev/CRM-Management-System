# Form Template Deals — Design Spec

Tanggal: 2026-12-16
Branch: `feat/business-category-template`

## Tujuan

Form Tambah Deal dan Edit Deal dapat dikonfigurasi seperti Form Template Leads. Company bisa punya
beberapa template Deals dengan satu template default. Setiap template Deals baru dimulai dari susunan
form Tambah Deal yang sekarang. Field tambahan bisa ditambah atau dihapus.

Dokumen Persyaratan **bukan** bagian dari template. Isinya tetap diambil dari evidence tahap pertama
Deals, sesuai jenis pembayaran, dan selalu tampil di bawah form.

## Skema yang sama dengan Leads

| Aspek | Leads (sudah ada) | Deals (baru) |
|---|---|---|
| Template | `LeadFormTemplate` | tabel yang sama, kolom baru `entity_type` = `deal` |
| Versi | `LeadFormTemplateVersion.fields` (JSON) | sama |
| Default | satu per company (`default_guard`) | satu per company **per entity** |
| Template standar | dibuat otomatis saat form pertama kali dibuka | sama (lazy) |
| Data tersimpan | `lead.form_template_version_id`, `lead.custom_values` | Deal tersimpan di tabel `lead`: kolom terpisah `deal_form_template_version_id`, `deal_custom_values` |
| Editor, preview, versi, duplikat | halaman Form Template | sama, dengan tab **Leads / Deals** |

### Perubahan database (migrasi tambah-saja)

- `lead_form_templates.entity_type VARCHAR(10) NOT NULL DEFAULT 'lead'`.
- Unique key `(company_id, name)` → `(company_id, entity_type, name)`.
- Unique key `(company_id, default_guard)` → `(company_id, entity_type, default_guard)`.
- (Deal adalah row tabel `lead`) `lead.deal_form_template_version_id VARCHAR(36) NULL` (FK ke versi, ON DELETE SET NULL) dan
  `lead.deal_custom_values JSON NULL`.
- Data lama tidak diubah. Semua template lama otomatis menjadi `lead`. Company yang sudah ada mendapat
  template Deals standar saat form Deal pertama kali dibuka.

## Katalog field sistem Deals

| Key | Label | Tipe | Sifat |
|---|---|---|---|
| `deal_lead` | Lead | LEAD | selalu ada, wajib |
| `deal_project` | Project | PROJECT | selalu ada, wajib |
| `deal_unit` | Unit / Properti | UNIT | selalu ada, wajib, butuh `deal_project` |
| `deal_amount` | Harga Deal | CURRENCY | selalu ada, wajib |
| `deal_payment` | Jenis Pembayaran (+ Bank untuk KPR) | PAYMENT_METHOD | selalu ada, wajib |
| `deal_closing` | Target Closing | DATE | selalu ada, wajib |
| `deal_stage` | Fase Deal (otomatis, tampilan saja) | DEAL_STAGE | selalu ada |
| `deal_notes` | Catatan | TEXTAREA | opsional, bisa dihapus |

Field yang **selalu ada** dibutuhkan logika bisnis: reservasi unit, harga, evidence per jenis
pembayaran, dan closing. Label, urutan, placeholder, dan bantuannya bisa diubah, tetapi field ini
tidak bisa dihapus. Selain itu tersedia semua jenis custom field Leads (teks, angka, pilihan, tanggal,
section, dan seterusnya) yang bisa ditambah atau dihapus.

## Alur

- **Tambah Deal** (dialog di halaman Deals):
  1. Form dirender dari template default Deals.
  2. Dokumen Persyaratan ditampilkan di bawahnya.
  3. Backend memvalidasi field sistem seperti sekarang, memvalidasi custom field sesuai versi
     template, lalu menyimpan `form_template_version_id` dan `custom_values`.
- **Convert Lead → Deal** (dari form Lead dengan opsi buat deal) memakai template default Deals yang
  sama untuk bagian deal-nya.
- **Edit Deal** memakai versi template yang dipakai saat deal dibuat (snapshot), sama seperti Edit
  Lead. Deal lama tanpa versi memakai template standar.
- **Detail Deal** menampilkan nilai custom field.
- **Template kategori bisnis**: `cloneTenantTemplate` sudah menyalin semua `LeadFormTemplate` beserta
  versinya, sehingga template Deals ikut tersalin. Menu Form Template di Atur Template mendapat tab Deals.

## Tahapan

1. **Backend**
   - Migrasi `entity_type` dan kolom deal.
   - Katalog field sistem Deals dan validasinya.
   - Endpoint template mendukung `entityType`.
   - `GET /api/deal-form` untuk template default, dibuat otomatis bila belum ada.
   - Create/update deal menyimpan dan memvalidasi custom field.
   - Tes.
2. **Konfigurasi frontend**: tab Leads/Deals di Form Template; editor, preview, dan versi memakai
   katalog field sesuai entity.
3. **Form Deal**: Tambah Deal, Convert Lead → Deal, dan Edit Deal dirender dari template; detail
   deal menampilkan custom field.

## Di luar cakupan

- Dokumen Persyaratan sebagai field template.
- Memilih template saat Tambah Deal: selalu memakai default, sama seperti Leads.
- Sinkronisasi perubahan template ke deal lama.
