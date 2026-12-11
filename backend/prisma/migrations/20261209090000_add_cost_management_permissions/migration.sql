-- Cost Management (penggabungan CBS) tahap 1: permission, role sistem baru, dan permission bawaan.
-- Hanya menambah data. Baris role_permission yang sudah ada tidak diubah atau dihapus, jadi pengaturan Admin Perusahaan aman.
-- Daftar ini sama dengan backend/src/usecases/auth/defaultRolePermissions.ts.

INSERT INTO `permission` (`id`, `code`, `name`, `module`, `feature`, `description`)
VALUES
    ('00000000-0000-4000-8000-000000002001', 'cost.projects.view', 'Lihat Proyek Konstruksi', 'Cost Management', 'Proyek Konstruksi', 'Melihat proyek konstruksi dan anggotanya.'),
    ('00000000-0000-4000-8000-000000002002', 'cost.projects.manage', 'Kelola Proyek Konstruksi', 'Cost Management', 'Proyek Konstruksi', 'Membuat, mengubah, dan menutup proyek konstruksi beserta anggotanya.'),
    ('00000000-0000-4000-8000-000000002003', 'cost.master.view', 'Lihat Master Biaya', 'Cost Management', 'Master Data', 'Melihat kategori CBS, vendor, dan deskripsi item biaya.'),
    ('00000000-0000-4000-8000-000000002004', 'cost.master.manage', 'Kelola Master Biaya', 'Cost Management', 'Master Data', 'Mengelola kategori CBS, vendor, dan deskripsi item biaya.'),
    ('00000000-0000-4000-8000-000000002005', 'cost.planning.view', 'Lihat Perencanaan', 'Cost Management', 'WBS & Termin', 'Melihat WBS, RAB, dan termin proyek.'),
    ('00000000-0000-4000-8000-000000002006', 'cost.planning.manage', 'Kelola Perencanaan', 'Cost Management', 'WBS & Termin', 'Mengelola WBS, RAB, termin, dan alokasi volume.'),
    ('00000000-0000-4000-8000-000000002007', 'cost.in.view', 'Lihat Cost In', 'Cost Management', 'Cost In', 'Melihat pemasukan proyek.'),
    ('00000000-0000-4000-8000-000000002008', 'cost.in.create', 'Catat Cost In', 'Cost Management', 'Cost In', 'Mencatat pemasukan proyek.'),
    ('00000000-0000-4000-8000-000000002009', 'cost.out.view', 'Lihat Pengeluaran', 'Cost Management', 'Cost Control', 'Melihat pengeluaran proyek.'),
    ('00000000-0000-4000-8000-000000002010', 'cost.out.create', 'Catat Pengeluaran', 'Cost Management', 'Cost Control', 'Mencatat pengeluaran proyek beserta nota.'),
    ('00000000-0000-4000-8000-000000002011', 'cost.out.approve', 'Setujui Pengeluaran', 'Cost Management', 'Cost Control', 'Menyetujui atau menolak pengeluaran proyek.'),
    ('00000000-0000-4000-8000-000000002012', 'cost.progress.view', 'Lihat Progress', 'Cost Management', 'Progress Monitoring', 'Melihat progres pekerjaan proyek.'),
    ('00000000-0000-4000-8000-000000002013', 'cost.progress.create', 'Catat Progress', 'Cost Management', 'Progress Monitoring', 'Mencatat progres pekerjaan beserta foto.'),
    ('00000000-0000-4000-8000-000000002014', 'cost.report.view', 'Lihat Cost Report', 'Cost Management', 'Cost Report', 'Melihat laporan biaya proyek.')
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`), `module` = VALUES(`module`), `feature` = VALUES(`feature`), `description` = VALUES(`description`);

INSERT INTO `role` (`id`, `code`, `name`, `description`)
VALUES
    ('00000000-0000-4000-8000-000000000104', 'project_manager', 'Project Manager', 'Mengelola proyek konstruksi, anggaran, dan persetujuan biaya.'),
    ('00000000-0000-4000-8000-000000000105', 'mandor', 'Mandor', 'Mencatat pengeluaran dan progres pekerjaan proyek konstruksi.')
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`), `description` = VALUES(`description`);

-- Company yang dibuat setelah migrasi RBAC belum punya role_permission sama sekali: isi permission bawaan role lama.
-- Company yang sudah punya role_permission dilewati agar pengaturan Admin Perusahaan tidak ditimpa.
CREATE TEMPORARY TABLE `_company_without_access` AS
SELECT c.`id` FROM `company` c
WHERE NOT EXISTS (SELECT 1 FROM `role_permission` existing WHERE existing.`company_id` = c.`id`);

INSERT IGNORE INTO `role_permission` (`company_id`, `role_id`, `permission_id`)
SELECT c.`id`, r.`id`, p.`id`
FROM `_company_without_access` c CROSS JOIN `role` r CROSS JOIN `permission` p
WHERE r.`code` IN ('super_admin', 'owner')
  AND p.`code` NOT LIKE 'cost.%';

INSERT IGNORE INTO `role_permission` (`company_id`, `role_id`, `permission_id`)
SELECT c.`id`, r.`id`, p.`id`
FROM `_company_without_access` c CROSS JOIN `role` r CROSS JOIN `permission` p
WHERE r.`code` = 'member'
  AND p.`code` IN (
      'users.view', 'leads.view', 'leads.create', 'leads.update',
      'deals.view', 'deals.create', 'deals.update',
      'projects.view', 'reservations.view', 'reservations.create', 'availability.view'
  );

DROP TEMPORARY TABLE `_company_without_access`;

-- Permission Cost Management: Super Admin, Admin Perusahaan, dan Project Manager mendapat semuanya. Sales tidak.
INSERT IGNORE INTO `role_permission` (`company_id`, `role_id`, `permission_id`)
SELECT c.`id`, r.`id`, p.`id`
FROM `company` c CROSS JOIN `role` r CROSS JOIN `permission` p
WHERE r.`code` IN ('super_admin', 'owner', 'project_manager')
  AND p.`code` LIKE 'cost.%';

INSERT IGNORE INTO `role_permission` (`company_id`, `role_id`, `permission_id`)
SELECT c.`id`, r.`id`, p.`id`
FROM `company` c CROSS JOIN `role` r CROSS JOIN `permission` p
WHERE r.`code` = 'mandor'
  AND p.`code` IN (
      'cost.projects.view', 'cost.master.view', 'cost.planning.view',
      'cost.out.view', 'cost.out.create', 'cost.progress.view', 'cost.progress.create'
  );
