# Kategori Bisnis & Template Konfigurasi Company — Design Spec

Tanggal: 2026-12-15
Branch: `feat/cost-management`
Status: disetujui untuk diimplementasikan bertahap (tahap 1 → 4)

## 1. Latar belakang

Company baru saat ini hanya mendapat data bawaan yang di-hardcode di `backend/src/usecases/auth/tenantDefaults.ts`
(status, jenis aktivitas, fasilitas proyek, bank pembiayaan, permission role). Konfigurasi lain — pipeline,
label, form template, sumber leads, kategori produk, atribut, dll. — kosong sehingga setiap company harus
menyusun dari nol.

## 2. Tujuan

- Super Admin mengelola **Kategori Bisnis** (mis. Properti, Kontraktor).
- Setiap kategori punya **company template** tersembunyi yang dikonfigurasi Super Admin memakai halaman
  yang sudah ada (CRM Configuration, Product Management, Role & Permission, Master Data Finance/Cost).
- Saat membuat company baru dengan kategori tertentu, seluruh konfigurasi template **disalin** ke company baru.
- ID kategori disimpan di company (`business_category_id`) sebagai asal template.

## 3. Keputusan desain

| Topik | Keputusan |
|---|---|
| Bentuk template | Company sungguhan bertanda `is_template = true` (bukan JSON) agar semua editor yang ada bisa dipakai ulang dan template otomatis mengikuti fitur baru. |
| Hubungan template → company | **Salin sekali (snapshot)** saat company dibuat. Perubahan template **tidak** mengubah company yang sudah ada. |
| Alasan tidak live-sync | Konfigurasi company sudah dipakai datanya (lead di fase pipeline, dsb.) dan company boleh menyesuaikan sendiri; sinkron otomatis berisiko merusak data / menimpa penyesuaian. |
| Propagasi ke company lama | **Ditunda** (lihat Tahap 4). Rencana awal: tombol manual **"Sinkronkan dari template"** mode **tambah-saja** (tidak mengubah/menghapus yang sudah ada). |
| Kategori | Dikelola Super Admin via CRUD (bukan daftar hardcode). |
| Produk/unit contoh | **Tidak** disalin — hanya konfigurasi. |
| Company tanpa kategori | Tetap memakai bawaan seperti sekarang (`createTenantDefaults`). |

## 4. Cakupan data yang disalin

### Disalin

| Area | Model Prisma | Catatan relasi |
|---|---|---|
| Pipeline | `Stage`, `StageEvidenceRequirement` | Requirement → `stageId` dipetakan ulang. Guard unik (`defaultGuard`, `terminalGuard`, `wonGuard`) ikut disalin apa adanya. |
| Status | `Status` | Guard (`defaultGuard`, `closingGuard`) ikut. |
| Label | `LeadLabel` | — |
| Form template | `LeadFormTemplate`, `LeadFormTemplateVersion` | Versi → `templateId` dipetakan; `currentVersionId` dipetakan ke versi baru; `updatedById`/`createdById` dikosongkan. **Cek di tahap 2**: apakah JSON `fields` menyimpan ID entitas lain (sumber, label, fase). Bila ya, ID di dalam JSON ikut dipetakan. |
| Sumber & campaign | `Source`, `LeadCampaign` | Campaign → `sourceId` dipetakan. |
| Jenis aktivitas | `LeadActivityType` | — |
| ~~Kategori produk~~ | `ProductCategory` | **Tidak disalin** (revisi saat implementasi): model ini ternyata hierarki lokasi proyek (PROJECT/CLUSTER/BLOCK/TOWER/FLOOR + siteplan), jadi termasuk data, bukan konfigurasi. |
| Atribut & karakteristik | `Attribute`, `Characteristic` | — |
| Fasilitas proyek | `ProjectFacility` | — |
| Bank pembiayaan | `FinancingBank` | — |
| Finance | `FinanceExpenseCategory` | — |
| Cost | `CostCategory`, `CostItemDescription` | `createdById` dikosongkan. |
| Akses | `RolePermission` | Permission tiap role (menu aktif) disalin per role. |

### Tidak disalin

Lead/deal, customer, organisasi, produk/varian/unit/harga/media, reservasi, proyek cost & transaksinya,
transaksi & rekening Finance (nomor rekening/saldo spesifik company), vendor, user, override `UserPermission`,
audit log, file upload.

> Sebelum implementasi tahap 2, daftar model dicek ulang terhadap `schema.prisma` agar tidak ada tabel
> konfigurasi yang terlewat.

## 5. Tahapan

### Tahap 1 — Database

Migrasi manual baru (`2026121xxxxxxx_add_business_categories`), hanya menambah tabel & kolom:

**Tabel `business_category`**

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | VARCHAR(36) PK | UUID |
| `name` | VARCHAR(100) UNIQUE | |
| `description` | VARCHAR(255) NULL | |
| `template_company_id` | VARCHAR(36) UNIQUE, FK → `company.id` | company template |
| `created_at`, `updated_at` | DATETIME(6) | |

**Kolom baru `company`**

| Kolom | Tipe | Keterangan |
|---|---|---|
| `business_category_id` | VARCHAR(36) NULL, FK → `business_category.id` ON DELETE SET NULL | |
| `is_template` | BOOLEAN NOT NULL DEFAULT false | |

Collation tabel baru mengikuti tabel lain (`utf8mb4_unicode_ci`) — pelajaran dari error 1267 migrasi menu permission.

Penyembunyian company template (backend):
- Daftar company Super Admin, filter company User Management, pilihan company Role & Permission,
  `requireManagedCompany` (Role & Permission per company) → kecualikan `is_template = true`.
- Login: tidak berpengaruh karena template tidak punya user.
- (Revisi) Template tidak bisa dibuka lewat "Buka company" (act-as); hanya lewat halaman Atur Template dengan header `X-Template-Company` (khusus super admin, khusus company `is_template`).

Verifikasi: `npx tsc`, test backend, user menjalankan `npx prisma migrate deploy`.

### Tahap 2 — Backend: kategori & salin template

- `BusinessCategoryUseCase`:
  - `list` (dengan jumlah company pemakai), `create` (membuat company template "Template – {nama}" berisi
    `createTenantDefaults` + permission role bawaan, dalam satu transaksi), `update` (nama/deskripsi; nama template ikut),
    `delete` (hapus kategori + company template; company pemakai → `business_category_id` NULL via FK).
- `TenantTemplateCloner.clone(tx, templateCompanyId, targetCompanyId)`:
  - Menyalin model pada §4 sesuai urutan dependensi dengan peta ID lama → baru.
  - Berjalan di transaksi yang sama dengan pembuatan company.
- `SuperAdminUseCase.createCompany` menerima `businessCategoryId` opsional:
  - Ada → validasi kategori, buat company + owner, **clone dari template** (bukan `createTenantDefaults`),
    simpan `business_category_id`.
  - Tidak ada → perilaku lama.
- Route Super Admin (`requireSuperAdmin`): `GET/POST /api/admin/business-categories`,
  `PUT/DELETE /api/admin/business-categories/:id`. Validasi body di boundary.
- Test: urutan & pemetaan ID (stage→requirement, template→versi & `currentVersionId`, source→campaign,
  pohon kategori produk), isolasi tenant (tidak ada baris yang tetap menunjuk company template),
  createCompany dengan/tanpa kategori, hapus kategori.

### Tahap 3 — Frontend Super Admin

- Menu Super Admin baru **"Kategori Bisnis"** (`/admin/business-categories`):
  tabel (nama, deskripsi, jumlah company), tambah/edit (dialog kecil), hapus (`ConfirmModal`, jelaskan bahwa
  template ikut terhapus dan company pemakai tidak berubah), tombol **"Atur Template"** → membuka
  (revisi) halaman Super Admin sendiri `/admin/business-categories/{id}` berisi tab halaman konfigurasi yang sudah ada
  sebagai submenu sidebar (CRM, Spesifikasi, Fasilitas, Master Biaya tanpa Vendor, Kategori Pengeluaran). Role & permission
  tidak diatur di template: company baru mendapat permission bawaan, lalu disesuaikan per company.
- Form Tambah Company: dropdown **Kategori Bisnis** (opsional, "Tanpa kategori (bawaan)").
- Detail/daftar company: tampilkan kategori.
- Hook TanStack Query baru + invalidasi daftar company & kategori.

### Tahap 4 — Sinkronkan dari template (tambah-saja) — DITUNDA

> Ditunda 2026-12-16: masih banyak hal yang perlu disesuaikan. Untuk saat ini template hanya dipakai saat company dibuat.

- Aksi Super Admin per company: **"Sinkronkan dari template"** (hanya bila company punya kategori).
- Pratinjau dulu: daftar item template yang belum ada di company (dicocokkan lewat kunci unik natural:
  `name`/`code`/`entityType+name`, dll.), lalu konfirmasi.
- Hanya **menambah** item yang belum ada; item yang sudah ada tidak diubah/dihapus. Permission role: hanya
  menambah permission yang ada di template tapi belum ada di role company (opsional, dikonfirmasi di pratinjau).
- Satu transaksi; laporan hasil (jumlah ditambahkan per area).

## 6. Risiko & catatan

- **ID di dalam JSON** (`LeadFormTemplateVersion.fields`, `StageEvidenceRequirement` JSON) harus diperiksa sebelum tahap 2.
- **Guard unik** (default/terminal/won) — aman karena company target baru (kosong); di tahap 4 guard tidak disalin
  bila company sudah punya fase default/terminal/won.
- **Konfigurasi bawaan yang tergantung kode** (mis. `DEFAULT_STATUSES`, nama fase khusus) — pastikan fitur yang
  mencari baris tertentu berdasarkan nama/guard tetap menemukannya di company hasil salinan.
- **Company template tidak boleh bocor** ke statistik/daftar Super Admin; tambahkan test.
- Tidak ada perubahan pada company yang sudah ada saat migrasi.

## 7. Di luar cakupan

- Live-sync otomatis template → company.
- Menyalin data contoh (produk, unit, lead).
- Template untuk role/permission baru di luar role sistem.
