# Cost Management (Penggabungan CBS) — Tahap 1: Fondasi Role & Permission — Design

Tanggal: 2026-12-09
Status: rancangan disetujui, belum dikerjakan
Branch: `feat/cost-management-foundation`

## Latar belakang
Fitur sistem **Hexavara Cost Management (CBS)** dari project `cbs_intern_team_1` akan digabung ke CRM secara bertahap. CBS
adalah sistem biaya proyek konstruksi: master kategori biaya (CBS), vendor, proyek konstruksi, WBS/RAB, termin, cost in,
cost control dengan approval, progress monitoring, dan cost report.

Perbedaan utama dengan CRM:

| | CBS | CRM |
| --- | --- | --- |
| Backend | Express + Sequelize | Express + Prisma |
| Database | PostgreSQL, `sync({ alter: true })` | MySQL/MariaDB, Prisma migrations |
| Multi-company | Tidak ada | Per company (`tenantId`) |
| Role | Project Manager, Mandor | Super Admin, Admin Perusahaan (`owner`), Sales (`member`) + RBAC |

Kode CBS **tidak disalin**. Setiap modul ditulis ulang mengikuti pola CRM (Prisma, use case, validasi, isolasi per company),
dengan logika bisnis, kontrak API, dan tampilan CBS sebagai acuan. Data CBS lama **tidak dimigrasi**.

## Prinsip
1. **Fondasi CRM tidak boleh rusak.** Tahap 1 hanya menambah data RBAC dan penjaga akses. Tabel, endpoint, dan alur Lead, Deal,
   Product, Availability, Reservasi, dan Pricing tidak diubah.
2. **Akses diatur lewat role dan permission** yang sudah ada di CRM (`role`, `permission`, `role_permission`, `user_permission`,
   `requirePermission`, dan sidebar berbasis permission).
3. **Menu ditambahkan per tahap.** Menu sidebar Cost Management hanya muncul untuk fitur yang sudah selesai di tahap itu.

## Peta tahapan (keseluruhan)

| Tahap | Isi | Menu yang ditambahkan |
| --- | --- | --- |
| **1** | **Fondasi:** permission Cost Management, role Project Manager & Mandor, penjaga akses, permission bawaan company baru, halaman awal Cost Management | Cost Management → **Ringkasan** (halaman "sedang dalam pengembangan") |
| 2 | Master data: kategori CBS, vendor, deskripsi item biaya | Master Data |
| 3 | Proyek konstruksi, anggota proyek, pemilihan CBS | Proyek Konstruksi |
| 4 | WBS & RAB (biaya per kategori CBS) | (di dalam detail proyek) |
| 5 | Termin planning & alokasi volume | (di dalam detail proyek) |
| 6 | Cost In | (di dalam detail proyek) |
| 7 | Cost Control + approval + nota | (di dalam detail proyek) + Persetujuan Biaya |
| 8 | Progress monitoring + S-Curve + foto | (di dalam detail proyek) |
| 9 | Cost Report | (di dalam detail proyek) |

Setiap tahap punya spec dan plan sendiri dan disetujui sebelum dikerjakan.

## Tampilan
Cost Management **memakai sidebar yang sama** dengan CRM, sebagai grup baru di bawah grup CRM. Setiap user hanya melihat menu
yang permission-nya ia miliki.

```
Admin Perusahaan                  Project Manager / Mandor
─────────────────────             ─────────────────────
Dashboard                         COST MANAGEMENT
Product Management   >              Ringkasan
Availability & Res.  >              (menu tahap berikutnya)
Pricing Management   >
CRM
  Leads Management   >
  Deals Management
  CRM Configuration  >
COST MANAGEMENT
  Ringkasan
Settings
  Team · Role Management · ...
```

- **Admin Perusahaan:** semua menu CRM seperti sekarang, ditambah grup Cost Management.
- **Sales:** tidak berubah sama sekali (tidak melihat Cost Management).
- **Project Manager / Mandor:** hanya grup Cost Management. Setelah login langsung diarahkan ke `/cost`, dan halaman CRM
  dialihkan kembali ke `/cost`.
- **Super Admin:** tidak berubah. Saat membuka company, melihat menu seperti Admin Perusahaan, termasuk Cost Management.

## Keputusan

### 1. Permission baru, modul `Cost Management`
Ditambahkan lewat migrasi data (tanpa mengubah tabel). ID tetap agar idempoten.

| Kode | Nama | Fitur |
| --- | --- | --- |
| `cost.projects.view` | Lihat Proyek Konstruksi | Proyek Konstruksi |
| `cost.projects.manage` | Kelola Proyek Konstruksi | Proyek Konstruksi |
| `cost.master.view` | Lihat Master Biaya | Master Data |
| `cost.master.manage` | Kelola Master Biaya | Master Data |
| `cost.planning.view` | Lihat Perencanaan | WBS & Termin |
| `cost.planning.manage` | Kelola Perencanaan | WBS & Termin |
| `cost.in.view` | Lihat Cost In | Cost In |
| `cost.in.create` | Catat Cost In | Cost In |
| `cost.out.view` | Lihat Pengeluaran | Cost Control |
| `cost.out.create` | Catat Pengeluaran | Cost Control |
| `cost.out.approve` | Setujui Pengeluaran | Cost Control |
| `cost.progress.view` | Lihat Progress | Progress Monitoring |
| `cost.progress.create` | Catat Progress | Progress Monitoring |
| `cost.report.view` | Lihat Cost Report | Cost Report |

### 2. Role sistem baru
| Kode | Nama | Permission bawaan |
| --- | --- | --- |
| `project_manager` | Project Manager | Semua `cost.*` |
| `mandor` | Mandor | `cost.projects.view`, `cost.master.view`, `cost.planning.view`, `cost.out.view`, `cost.out.create`, `cost.progress.view`, `cost.progress.create` |

Pembagian untuk role yang sudah ada:
- `owner` (Admin Perusahaan): ditambah semua `cost.*`.
- `member` (Sales): **tidak** mendapat `cost.*`.
- `super_admin`: ditambah semua `cost.*`, mengikuti migrasi RBAC.

Kedua role baru menjadi **role sistem** (`SYSTEM_ROLE_CODES`): tampil di Role Management semua company, tidak bisa dihapus, dan
permission-nya bisa diatur per company seperti role sistem lain.

### 3. Penugasan role ke user
Role `project_manager` dan `mandor` bisa dipilih untuk user di:
- User Management dan Kelola User (super admin),
- Team (Admin Perusahaan).

Daftar role yang boleh diberikan diperluas dari `owner`/`member` menjadi `owner`/`member`/`project_manager`/`mandor` di
validasi backend dan pilihan role di frontend. Label: "Project Manager", "Mandor".

Aturan "minimal satu Admin Perusahaan aktif" tetap hanya menghitung `owner`.

### 4. Penjaga akses terpusat (wajib)
Saat ini sekitar 115 dari 150 endpoint belum memakai `requirePermission` dan hanya membedakan `owner` dengan selain owner.
Tanpa penjaga, Project Manager/Mandor akan diperlakukan seperti Sales di endpoint itu.

Aturannya, di `authMiddleware`: user dengan role **khusus Cost Management** (`project_manager`, `mandor`) hanya boleh
mengakses:
- `/api/auth/*` (login, logout, me, ganti password),
- `/api/cost/*` (semua endpoint Cost Management, mulai tahap 2),
- `/uploads/*` (tetap dibatasi per company oleh middleware upload).

Selain itu dibalas **403** "Anda tidak memiliki akses untuk melakukan tindakan ini." Role lain tidak terpengaruh.

Dengan aturan ini, endpoint CRM yang ada tidak perlu diubah satu per satu di tahap 1.

### 5. Permission bawaan untuk company baru (perbaikan)
Saat ini `role_permission` hanya diisi migrasi RBAC untuk company yang sudah ada saat migrasi berjalan. Company yang dibuat
setelahnya (pendaftaran atau Kelola Company) tidak punya `role_permission`, sehingga user-nya tidak melihat menu.

`createTenantDefaults` ditambah: salin permission bawaan untuk `owner`, `member`, `project_manager`, dan `mandor` ke company baru.
Daftar bawaan disimpan di satu tempat di kode (`defaultRolePermissions`) dan dipakai juga oleh migrasi tahap ini, sehingga
konsisten. Migrasi juga mengisi ulang company lama yang belum punya `role_permission` sama sekali (`INSERT IGNORE`).

### 6. Halaman `/cost`
Halaman awal Cost Management memakai komponen `UnderDevelopment` yang sudah ada, berisi penjelasan modul yang akan datang.
Hanya bisa dibuka user dengan salah satu permission `cost.*`.

## Yang tidak dikerjakan di tahap 1
- Tabel dan fitur CBS apa pun (master, proyek, WBS, dst.).
- Perubahan pada endpoint CRM yang ada, selain penjaga di `authMiddleware` untuk dua role baru.
- Migrasi data CBS lama.

## Risiko dan mitigasi
| Risiko | Mitigasi |
| --- | --- |
| Role baru tembus ke data CRM lewat endpoint tanpa permission | Penjaga terpusat di `authMiddleware` (allow-list) + test |
| Sales tiba-tiba melihat Cost Management | `member` tidak diberi `cost.*`; test menu dan permission |
| Company baru tanpa permission | `createTenantDefaults` + test |
| Migrasi menimpa permission yang sudah diatur Admin Perusahaan | Migrasi hanya `INSERT IGNORE` baris `cost.*` dan role baru; baris lama tidak diubah |

## Kriteria selesai
- Permission `cost.*` dan role `project_manager`/`mandor` tersedia di semua company (lama dan baru).
- Admin Perusahaan melihat menu Cost Management → Ringkasan; Sales tidak.
- User Project Manager/Mandor bisa dibuat, login, diarahkan ke `/cost`, tidak melihat menu CRM, dan semua endpoint CRM membalas 403.
- Company baru otomatis punya permission bawaan untuk semua role.
- Test backend, build, lint, dan type check lulus; tidak ada perubahan perilaku untuk Admin Perusahaan, Sales, dan Super Admin.
