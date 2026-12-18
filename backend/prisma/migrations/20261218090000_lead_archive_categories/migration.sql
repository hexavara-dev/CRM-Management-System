-- Kategori arsip Lead menjadi data master per company (sebelumnya ENUM tetap).
-- Kategori bawaan dibuat untuk setiap company, data arsip lama dipindahkan lewat `code`.

-- CreateTable
CREATE TABLE `lead_archive_categories` (
    `id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL,
    `code` VARCHAR(30) NULL,
    `name` VARCHAR(100) NOT NULL,
    `color` VARCHAR(20) NOT NULL,
    `is_system` BOOLEAN NOT NULL DEFAULT false,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updated_at` DATETIME(6) NOT NULL,

    INDEX `lead_archive_categories_company_id_sort_order_idx`(`company_id`, `sort_order`),
    UNIQUE INDEX `lead_archive_categories_company_id_name_key`(`company_id`, `name`),
    UNIQUE INDEX `lead_archive_categories_company_id_code_key`(`company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `lead_archive_categories` ADD CONSTRAINT `lead_archive_categories_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `company`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Kategori bawaan untuk setiap company yang sudah ada.
INSERT INTO `lead_archive_categories` (`id`, `company_id`, `code`, `name`, `color`, `is_system`, `is_active`, `sort_order`, `updated_at`)
SELECT UUID(), c.`id`, d.`code`, d.`name`, d.`color`, d.`is_system`, true, d.`sort_order`, CURRENT_TIMESTAMP(6)
FROM `company` c
CROSS JOIN (
    SELECT 'NOT_RESPOND' AS `code`, 'Not Respond' AS `name`, 'red' AS `color`, false AS `is_system`, 0 AS `sort_order`
    UNION ALL SELECT 'INVALID', 'Invalid', 'yellow', false, 1
    UNION ALL SELECT 'NOT_QUALIFIED', 'Not Qualified', 'purple', false, 2
    UNION ALL SELECT 'DEAL_LOST', 'Deal Lost', 'gray', true, 3
) d;

-- Kolom relasi baru dan pemindahan data arsip lama.
ALTER TABLE `lead` ADD COLUMN `archive_category_id` VARCHAR(36) NULL;

UPDATE `lead` l
JOIN `lead_archive_categories` ac ON ac.`company_id` = l.`company_id` AND ac.`code` = l.`archive_category`
SET l.`archive_category_id` = ac.`id`
WHERE l.`archive_category` IS NOT NULL;

DROP INDEX `lead_company_id_archive_category_archived_at_idx` ON `lead`;
ALTER TABLE `lead` DROP COLUMN `archive_category`;

CREATE INDEX `lead_company_id_archive_category_id_archived_at_idx` ON `lead`(`company_id`, `archive_category_id`, `archived_at`);

ALTER TABLE `lead` ADD CONSTRAINT `lead_archive_category_id_fkey` FOREIGN KEY (`archive_category_id`) REFERENCES `lead_archive_categories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Permission menu pengaturan Kategori Arsip; diberikan ke role/user yang punya akses Leads Activity.
INSERT INTO `permission` (`id`, `code`, `name`, `module`, `feature`, `description`, `updated_at`)
VALUES
    ('00000000-0000-4000-8000-000000001082', 'crm-config.archive-categories.view', 'Lihat Kategori Arsip', 'CRM Configuration', 'Kategori Arsip Leads', 'Melihat kategori arsip leads.', CURRENT_TIMESTAMP(6)),
    ('00000000-0000-4000-8000-000000001083', 'crm-config.archive-categories.manage', 'Kelola Kategori Arsip', 'CRM Configuration', 'Kategori Arsip Leads', 'Mengubah kategori arsip leads.', CURRENT_TIMESTAMP(6))
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`), `module` = VALUES(`module`), `feature` = VALUES(`feature`), `description` = VALUES(`description`), `updated_at` = CURRENT_TIMESTAMP(6);

INSERT IGNORE INTO `role_permission` (`company_id`, `role_id`, `permission_id`)
SELECT rp.`company_id`, rp.`role_id`, target.`id`
FROM `role_permission` rp
JOIN `permission` source ON source.`id` = rp.`permission_id`
JOIN `permission` target ON target.`code` = REPLACE(source.`code`, 'lead-activities', 'archive-categories')
WHERE source.`code` IN ('crm-config.lead-activities.view', 'crm-config.lead-activities.manage');

INSERT IGNORE INTO `user_permission` (`company_id`, `user_id`, `permission_id`, `is_allowed`)
SELECT up.`company_id`, up.`user_id`, target.`id`, up.`is_allowed`
FROM `user_permission` up
JOIN `permission` source ON source.`id` = up.`permission_id`
JOIN `permission` target ON target.`code` = REPLACE(source.`code`, 'lead-activities', 'archive-categories')
WHERE source.`code` IN ('crm-config.lead-activities.view', 'crm-config.lead-activities.manage');
