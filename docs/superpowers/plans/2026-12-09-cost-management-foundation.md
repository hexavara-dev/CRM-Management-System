# Rencana Implementasi Cost Management — Tahap 1: Fondasi Role & Permission

**Tujuan:** Membangun tahap 1 sesuai [dokumen desain](../specs/2026-12-09-cost-management-foundation-design.md): permission dan
role Cost Management, penjaga akses untuk role baru, permission bawaan company baru, penugasan role, dan halaman awal `/cost`.

**Arsitektur:** RBAC yang sudah ada (`role`, `permission`, `role_permission`, `user_permission`, `requirePermission`, sidebar
berbasis permission). Tidak ada tabel baru dan tidak ada perubahan endpoint CRM.

**Stack:** Prisma 7, MySQL/MariaDB, Jest, Next.js 16, TanStack Query.

## Sebelum mulai
- [ ] Spec disetujui.
- [ ] Database lokal sudah menerapkan semua migrasi `main` (`npx prisma migrate status` up to date).
- [ ] Backup database staging tersedia sebelum deploy (database **dan** folder upload).

Setiap task diakhiri commit tersendiri. Seluruh tahap 1 adalah satu PR. Jangan menjalankan `migrate reset` atau SQL destruktif.

## Task 1 — Daftar permission dan role bawaan di kode
**File:** `backend/src/usecases/auth/defaultRolePermissions.ts` (baru)

- [ ] Konstanta kode permission `cost.*` dan role `project_manager`, `mandor`.
- [ ] `COST_ONLY_ROLES = ['project_manager', 'mandor']`.
- [ ] `DEFAULT_ROLE_PERMISSIONS`: peta role → kode permission bawaan untuk `owner`, `member`, `project_manager`, `mandor`.
      Untuk `owner` dan `member`, isinya sama dengan migrasi RBAC yang ada ditambah aturan `cost.*` dari spec.
- [ ] Test: `member` tidak memuat `cost.*`; `mandor` tidak memuat `cost.out.approve`, `cost.*.manage`, atau permission CRM.

## Task 2 — Migrasi data RBAC
**File:** `backend/prisma/migrations/<timestamp>_add_cost_management_permissions/migration.sql`

- [ ] `INSERT ... ON DUPLICATE KEY UPDATE` 14 permission `cost.*` (ID tetap).
- [ ] `INSERT ... ON DUPLICATE KEY UPDATE` role `project_manager` dan `mandor` (ID tetap).
- [ ] `INSERT IGNORE INTO role_permission` untuk semua company:
      `super_admin` + `owner` → semua `cost.*`; `project_manager` → semua `cost.*`; `mandor` → daftar spec.
- [ ] `INSERT IGNORE` permission bawaan `owner`/`member` untuk company yang belum punya `role_permission` sama sekali.
- [ ] Tidak ada `UPDATE`/`DELETE` pada baris `role_permission` yang sudah ada.
- [ ] Cek lokal: `migrate deploy`, lalu hitung `role_permission` per role per company.

## Task 3 — Permission bawaan untuk company baru
**File:** `backend/src/usecases/auth/tenantDefaults.ts`

- [ ] `createTenantDefaults` membuat `role_permission` dari `DEFAULT_ROLE_PERMISSIONS` (cari ID role dan permission berdasarkan kode).
- [ ] Berlaku untuk pendaftaran (`onboard`) dan Kelola Company (super admin), karena keduanya memakai fungsi ini.
- [ ] Test: company baru mendapat permission bawaan semua role.

## Task 4 — Role sistem dan penugasan role
**File:** `RoleManagementUseCase.ts`, `SuperAdminUseCase.ts`, `validation/superAdmin.ts`, `CrmRequestValidation.ts`,
`frontend/lib/roles.ts`, dialog user di `app/admin`, halaman Team, `schemas/invite.schema.ts`

- [ ] `SYSTEM_ROLE_CODES` ditambah `project_manager`, `mandor`.
- [ ] Role yang boleh diberikan ke user: `owner`, `member`, `project_manager`, `mandor`.
- [ ] Aturan admin aktif terakhir tetap hanya menghitung `owner`.
- [ ] `ROLE_LABEL` dan pilihan role di frontend ditambah "Project Manager" dan "Mandor".
- [ ] Test: membuat/mengubah user menjadi `project_manager`/`mandor` berhasil; `super_admin` tetap ditolak.

## Task 5 — Penjaga akses untuk role Cost Management
**File:** `backend/src/presentation/middlewares/AuthMiddleware.ts`

- [ ] Setelah user dimuat: jika role ada di `COST_ONLY_ROLES` dan path bukan `/api/auth/*`, `/api/cost/*`, atau `/uploads/*`,
      balas 403.
- [ ] Super admin yang membuka company tetap berperan `owner` (tidak terpengaruh).
- [ ] Test: `mandor` ke `/api/lead`, `/api/products`, `/api/deal/:id/payments` → 403; ke `/api/auth/me` → lolos;
      `owner` dan `member` tidak terpengaruh.
- [ ] Uji API lokal dengan user `mandor` sungguhan ke beberapa endpoint CRM tanpa `requirePermission`.

## Task 6 — Frontend: menu, halaman `/cost`, dan pengalihan
**File:** `components/Sidebar.tsx`, `components/auth/auth-provider.tsx`, `app/cost/page.tsx` (baru), `lib/roles.ts`

- [ ] Grup sidebar **Cost Management** → **Ringkasan** (`/cost`), tampil jika user punya salah satu `cost.*`.
- [ ] Role `project_manager`/`mandor`: menu CRM tidak tampil; setelah login diarahkan ke `/cost`; membuka halaman CRM dialihkan ke `/cost`.
- [ ] Halaman `/cost` memakai `PageHeader`, `PageIntro`, dan `UnderDevelopment`.
- [ ] Breadcrumb otomatis mengenali menu Cost Management.
- [ ] Cek browser: Admin Perusahaan (CRM + Cost Management), Sales (tidak berubah), Mandor (hanya Cost Management).

## Task 7 — Verifikasi dan PR
- [ ] Backend: `npm run build`, `npm run lint`, `npm test -- --runInBand`.
- [ ] Frontend: `npx tsc --noEmit`, `npm run lint`, `npm run build`.
- [ ] Uji API dan browser sesuai kriteria selesai di spec.
- [ ] Judul dan deskripsi PR, termasuk migrasi dan langkah setelah deploy.
