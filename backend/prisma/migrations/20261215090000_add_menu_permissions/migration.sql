-- Permission per menu: setiap menu punya izin sendiri sehingga menu tersembunyi bila izin "Lihat"-nya tidak dicentang.
-- Idempoten: ID tetap, INSERT ... ON DUPLICATE KEY UPDATE, dan backfill memakai INSERT IGNORE.

INSERT INTO `permission` (`id`, `code`, `name`, `module`, `feature`, `description`, `updated_at`)
VALUES
    ('00000000-0000-4000-8000-000000001060', 'dashboard.view', 'Lihat Dashboard', 'Dashboard', 'Dashboard CRM', 'Melihat dashboard dan statistik CRM.', CURRENT_TIMESTAMP(6)),
    ('00000000-0000-4000-8000-000000001032', 'pricing.view', 'Lihat Pricing', 'Product Management', 'Pricing', 'Melihat harga unit dan penyesuaian harga.', CURRENT_TIMESTAMP(6)),
    ('00000000-0000-4000-8000-000000001033', 'pricing.manage', 'Kelola Pricing', 'Product Management', 'Pricing', 'Mengubah harga unit dan penyesuaian harga.', CURRENT_TIMESTAMP(6)),
    ('00000000-0000-4000-8000-000000001015', 'viewings.view', 'Lihat Visit Schedule', 'CRM', 'Visit Schedule Leads', 'Melihat jadwal kunjungan leads.', CURRENT_TIMESTAMP(6)),
    ('00000000-0000-4000-8000-000000001016', 'viewings.manage', 'Kelola Visit Schedule', 'CRM', 'Visit Schedule Leads', 'Membuat, mengubah, dan menyelesaikan jadwal kunjungan.', CURRENT_TIMESTAMP(6)),
    ('00000000-0000-4000-8000-000000001017', 'leads.archive.view', 'Lihat Arsip Leads', 'CRM', 'Arsip Leads', 'Melihat daftar leads yang diarsipkan.', CURRENT_TIMESTAMP(6)),
    ('00000000-0000-4000-8000-000000001018', 'leads.archive.manage', 'Kelola Arsip Leads', 'CRM', 'Arsip Leads', 'Memulihkan leads dan mengubah kategori arsip.', CURRENT_TIMESTAMP(6)),
    ('00000000-0000-4000-8000-000000001024', 'deals.lost.view', 'Lihat Lost Deals', 'CRM', 'Lost Deals', 'Melihat pengajuan dan daftar deal lost.', CURRENT_TIMESTAMP(6)),
    ('00000000-0000-4000-8000-000000001070', 'crm-config.labels.view', 'Lihat Leads Label', 'CRM Configuration', 'Leads Label', 'Melihat konfigurasi label prospek.', CURRENT_TIMESTAMP(6)),
    ('00000000-0000-4000-8000-000000001071', 'crm-config.labels.manage', 'Kelola Leads Label', 'CRM Configuration', 'Leads Label', 'Mengubah konfigurasi label prospek.', CURRENT_TIMESTAMP(6)),
    ('00000000-0000-4000-8000-000000001072', 'crm-config.form-templates.view', 'Lihat Form Template', 'CRM Configuration', 'Form Template', 'Melihat template form leads.', CURRENT_TIMESTAMP(6)),
    ('00000000-0000-4000-8000-000000001073', 'crm-config.form-templates.manage', 'Kelola Form Template', 'CRM Configuration', 'Form Template', 'Mengubah template form leads.', CURRENT_TIMESTAMP(6)),
    ('00000000-0000-4000-8000-000000001074', 'crm-config.lead-pipeline.view', 'Lihat Leads Pipeline', 'CRM Configuration', 'Leads Pipeline', 'Melihat fase pipeline leads.', CURRENT_TIMESTAMP(6)),
    ('00000000-0000-4000-8000-000000001075', 'crm-config.lead-pipeline.manage', 'Kelola Leads Pipeline', 'CRM Configuration', 'Leads Pipeline', 'Mengubah fase pipeline leads.', CURRENT_TIMESTAMP(6)),
    ('00000000-0000-4000-8000-000000001076', 'crm-config.deal-pipeline.view', 'Lihat Deals Pipeline', 'CRM Configuration', 'Deals Pipeline', 'Melihat fase pipeline deals.', CURRENT_TIMESTAMP(6)),
    ('00000000-0000-4000-8000-000000001077', 'crm-config.deal-pipeline.manage', 'Kelola Deals Pipeline', 'CRM Configuration', 'Deals Pipeline', 'Mengubah fase pipeline deals.', CURRENT_TIMESTAMP(6)),
    ('00000000-0000-4000-8000-000000001078', 'crm-config.lead-sources.view', 'Lihat Leads Source', 'CRM Configuration', 'Leads Source', 'Melihat sumber dan campaign leads.', CURRENT_TIMESTAMP(6)),
    ('00000000-0000-4000-8000-000000001079', 'crm-config.lead-sources.manage', 'Kelola Leads Source', 'CRM Configuration', 'Leads Source', 'Mengubah sumber dan campaign leads.', CURRENT_TIMESTAMP(6)),
    ('00000000-0000-4000-8000-000000001080', 'crm-config.lead-activities.view', 'Lihat Leads Activity', 'CRM Configuration', 'Leads Activity', 'Melihat jenis aktivitas leads.', CURRENT_TIMESTAMP(6)),
    ('00000000-0000-4000-8000-000000001081', 'crm-config.lead-activities.manage', 'Kelola Leads Activity', 'CRM Configuration', 'Leads Activity', 'Mengubah jenis aktivitas leads.', CURRENT_TIMESTAMP(6))
ON DUPLICATE KEY UPDATE
    `name` = VALUES(`name`),
    `module` = VALUES(`module`),
    `feature` = VALUES(`feature`),
    `description` = VALUES(`description`);

-- Peta permission baru -> permission sumber (akses yang selama ini membuka menu tersebut).
CREATE TEMPORARY TABLE `tmp_menu_permission_source` (
    `new_code` VARCHAR(100) NOT NULL,
    `source_code` VARCHAR(100) NOT NULL,
    PRIMARY KEY (`new_code`, `source_code`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `tmp_menu_permission_source` (`new_code`, `source_code`) VALUES
    ('pricing.view', 'projects.manage'),
    ('pricing.manage', 'projects.manage'),
    ('viewings.view', 'leads.view'),
    ('viewings.manage', 'leads.update'),
    ('leads.archive.view', 'leads.view'),
    ('leads.archive.manage', 'leads.update'),
    ('deals.lost.view', 'deals.view'),
    ('crm-config.labels.view', 'settings.view'),
    ('crm-config.labels.manage', 'settings.manage'),
    ('crm-config.form-templates.view', 'settings.view'),
    ('crm-config.form-templates.manage', 'settings.manage'),
    ('crm-config.lead-pipeline.view', 'settings.view'),
    ('crm-config.lead-pipeline.manage', 'settings.manage'),
    ('crm-config.deal-pipeline.view', 'settings.view'),
    ('crm-config.deal-pipeline.manage', 'settings.manage'),
    ('crm-config.lead-sources.view', 'settings.view'),
    ('crm-config.lead-sources.manage', 'settings.manage'),
    ('crm-config.lead-activities.view', 'settings.view'),
    ('crm-config.lead-activities.manage', 'settings.manage');

-- Role: setiap role yang punya permission sumber di sebuah company mendapat permission baru di company itu.
INSERT IGNORE INTO `role_permission` (`company_id`, `role_id`, `permission_id`)
SELECT rp.`company_id`, rp.`role_id`, target.`id`
FROM `role_permission` rp
JOIN `permission` source ON source.`id` = rp.`permission_id`
JOIN `tmp_menu_permission_source` map ON map.`source_code` = source.`code`
JOIN `permission` target ON target.`code` = map.`new_code`;

-- Dashboard CRM selama ini hanya untuk Admin Perusahaan (dan super admin).
INSERT IGNORE INTO `role_permission` (`company_id`, `role_id`, `permission_id`)
SELECT c.`id`, r.`id`, p.`id`
FROM `company` c
CROSS JOIN `role` r
CROSS JOIN `permission` p
WHERE p.`code` = 'dashboard.view'
  AND r.`code` IN ('super_admin', 'owner');

-- Override per user ikut disalin agar akses efektif user tidak berubah.
INSERT IGNORE INTO `user_permission` (`company_id`, `user_id`, `permission_id`, `is_allowed`)
SELECT up.`company_id`, up.`user_id`, target.`id`, up.`is_allowed`
FROM `user_permission` up
JOIN `permission` source ON source.`id` = up.`permission_id`
JOIN `tmp_menu_permission_source` map ON map.`source_code` = source.`code`
JOIN `permission` target ON target.`code` = map.`new_code`;

DROP TEMPORARY TABLE `tmp_menu_permission_source`;
