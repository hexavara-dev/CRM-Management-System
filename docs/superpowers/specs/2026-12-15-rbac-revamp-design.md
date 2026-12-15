# Perbaikan RBAC: Permission Lengkap, Centang per Modul/Menu, dan Pengaturan dari Super Admin

Status: Draft (menunggu persetujuan)
Tanggal: 2026-12-15

## Tujuan
1. Setiap menu punya permission, sehingga menu tidak muncul bila permission "Lihat"-nya tidak dicentang. Ini berlaku juga untuk Admin Perusahaan (owner).
2. Role Management bisa mencentang sekaligus **per modul** dan **per menu**.
3. Access Control per user: default **mengikuti role**, dan baru berbeda bila diubah manual. Terlihat permission mana yang di-override, dan ada tombol kembali ke role.
4. Super Admin punya menu sendiri ("Role & Permission") untuk mengatur role dan akses user **di company mana pun tanpa Buka Company**.
5. Permission role Admin Perusahaan hanya bisa diubah Super Admin, sehingga owner tidak bisa menyalakan sendiri modul yang dimatikan.

## Kondisi saat ini (discovery)
- Tabel `permission` (global; `module`, `feature`, `code`) dan `role_permission` / `user_permission` per company.
  - Permission efektif = override user ?? permission role.
  - Logika ini sudah ada di `AccessControlUseCase` dan `AuthUseCases.effectivePermissionCodes`.
- **Sudah benar:** penyimpanan Access Control hanya menyimpan perbedaan dari role (`desired === baseline` berarti override dihapus).
  - Yang kurang adalah UI-nya: tidak menunjukkan mana yang override dan tidak ada tombol "ikuti role".
- **Menu tanpa permission sendiri:**
  - Dashboard CRM (`/`, hanya owner).
  - Pricing Management (`admin || projects.manage`).
  - Visit Schedule Leads (ikut `leads.view`).
  - Lost Deals (ikut `deals.view`).
  - Arsip Leads (ikut `leads.view`).
  - Semua submenu CRM Configuration (satu `settings.view`).
  - Submenu Product Management (satu `projects.view`).
- **API tanpa cek permission:**
  - `GET /api/statistics`.
  - Sebagian route CRUD generik untuk baca. Perlu diaudit per route saat implementasi.
- Role Management dan Access Control hanya `requireRole('owner')`, dan owner bisa mengubah role `owner` sendiri.
- Halaman Super Admin baru punya Kelola Company dan User Management.

## Desain

### A. Katalog permission (migration data, idempoten, ID tetap seperti `COST_PERMISSIONS`)
Permission baru (view, ditambah manage bila menu punya aksi ubah):

| Modul | Menu | Permission baru |
|---|---|---|
| Dashboard | Dashboard CRM | `dashboard.view` |
| Product Management | Pricing | `pricing.view`, `pricing.manage` |
| Leads | Visit Schedule | `viewings.view`, `viewings.manage` |
| Leads | Arsip Leads | `leads.archive.view`, `leads.archive.manage` |
| Deals | Lost Deals | `deals.lost.view` (verifikasi tetap `deals.approve`) |

- Permission yang sudah ada tetap dipakai, supaya role dan override lama tidak rusak.
- **Agar tidak ada yang tiba-tiba kehilangan akses**, migration memberikan permission baru ke role yang selama ini sudah bisa membuka menu itu:
  - `dashboard.view` ke owner.
  - `pricing.*` ke role yang punya `projects.manage`.
  - `viewings.*` dan `leads.archive.*` ke role yang punya `leads.view` / `leads.update`.
  - `deals.lost.view` ke role yang punya `deals.view`.
- `createTenantDefaults` dan `DEFAULT_ROLE_PERMISSIONS` ikut diperbarui.

> Pertanyaan: apakah CRM Configuration perlu dipecah per submenu (Label, Form Template, Pipeline Leads, Pipeline Deals, Source, Activity)? Usulan: **ya**, menjadi `crm-config.<menu>.view/manage`, karena masing-masing halaman terpisah. Ini menambah 12 permission.

### B. Backend
- **Guard:**
  - `/api/statistics` diberi `requirePermission('dashboard.view')`.
  - Route pricing, viewings, archive, lost-deal, dan CRM config memakai permission baru.
  - Audit route baca CRUD generik supaya memakai permission `*.view` yang sesuai.
- **Role `owner` terkunci:**
  - `PUT /api/roles/:id` untuk role `owner` hanya boleh oleh Super Admin.
  - Owner tetap boleh mengubah role lain.
  - Override Access Control untuk user ber-role owner juga hanya boleh oleh Super Admin.
- **API Super Admin** (`requireSuperAdmin`, `companyId` dari URL, validasi company ada):
  - `GET/POST /api/admin/companies/:companyId/roles`, `PUT/DELETE .../roles/:roleId`.
  - `GET /api/admin/companies/:companyId/access-control/users`, `GET/PUT .../access-control/users/:userId`.
  - `DELETE .../access-control/users/:userId/overrides`: reset ke role.
  - Endpoint ini memakai ulang `RoleManagementUseCase` dan `AccessControlUseCase`, yang sudah menerima `companyId`.
- **Access Control:** response ditambah `overriddenPermissionIds` dan endpoint reset override (versi owner juga).
- **Test:** unit test untuk lock role owner, API admin (scope company), reset override, dan guard permission baru.

### C. Frontend
- **Sidebar:** semua menu memakai permission (tidak ada lagi `admin ||`), kecuali Team / Role Management / Access Control.
  - Setelah login, user diarahkan ke menu pertama yang boleh dibuka. Contoh: hanya punya permission CBS, berarti diarahkan ke `/cost`.
- **Komponen bersama `PermissionMatrix`** (dipakai Role Management, Access Control, dan halaman Super Admin):
  - Header modul: checkbox **centang semua modul** (tri-state: kosong / sebagian / penuh).
  - Baris menu (feature): checkbox **centang semua menu itu**.
  - Permission individual seperti sekarang.
  - Mode user: badge "Diubah" pada permission yang berbeda dari role, dan tombol **"Kembalikan ke role"**.
- **Role Management:** memakai `PermissionMatrix`. Role Admin Perusahaan tampil read-only untuk owner, dengan keterangan "Diatur oleh Super Admin".
- **Access Control:** memakai `PermissionMatrix` mode user.
- **Super Admin → menu baru "Role & Permission"** (`/admin/permissions`):
  - Pilih company (searchable).
  - Tab **Role**: daftar role company dan edit permission, termasuk Admin Perusahaan.
  - Tab **Akses User**: pilih user, override per user, kembalikan ke role.

## Tahapan
1. Katalog permission dan migration (termasuk backfill ke role lama), serta pembaruan default tenant baru.
2. Backend: guard route, lock role owner, API Super Admin, reset override, test.
3. Frontend: `PermissionMatrix`, Role Management, Access Control.
4. Frontend: halaman Super Admin "Role & Permission", serta sidebar dan redirect berbasis permission.

Setiap tahap dilaporkan dan menunggu "lanjut".

## Risiko
- Guard route baca yang sebelumnya terbuka bisa membuat role kustom kehilangan akses bila permission view-nya belum dicentang. Mitigasinya adalah backfill pada tahap 1.
- Sesi aktif membaca permission dari DB per request (middleware), jadi perubahan langsung berlaku. Menu di frontend baru ter-update setelah `/api/auth/me` di-refresh.
