-- Finance tahap 1: master rekening kas & bank (opsional terikat proyek) dan permission Finance.
-- Hanya menambah tabel dan data; tidak mengubah tabel lain.

CREATE TABLE `finance_accounts` (
    `id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL,
    `code` VARCHAR(30) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `type` ENUM('KAS', 'BANK') NOT NULL,
    `account_number` VARCHAR(50) NULL,
    `owner_name` VARCHAR(150) NOT NULL,
    `opening_balance` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `project_id` VARCHAR(36) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updated_at` DATETIME(6) NOT NULL,

    INDEX `finance_accounts_company_id_is_active_idx`(`company_id`, `is_active`),
    INDEX `finance_accounts_project_id_idx`(`project_id`),
    UNIQUE INDEX `finance_accounts_company_id_code_key`(`company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `finance_accounts` ADD CONSTRAINT `finance_accounts_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `company`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `finance_accounts` ADD CONSTRAINT `finance_accounts_project_id_fkey` FOREIGN KEY (`project_id`) REFERENCES `cost_projects`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- Permission Finance. Daftar ini sama dengan backend/src/usecases/auth/defaultRolePermissions.ts.
INSERT INTO `permission` (`id`, `code`, `name`, `module`, `feature`, `description`)
VALUES
    ('00000000-0000-4000-8000-000000002015', 'cost.finance.view', 'Lihat Finance', 'Cost Management', 'Finance', 'Melihat rekening kas & bank dan data keuangan.'),
    ('00000000-0000-4000-8000-000000002016', 'cost.finance.manage', 'Kelola Finance', 'Cost Management', 'Finance', 'Mengelola rekening kas & bank dan data keuangan.')
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`), `module` = VALUES(`module`), `feature` = VALUES(`feature`), `description` = VALUES(`description`);

-- Super Admin, Admin Perusahaan, dan Project Manager mendapat permission Finance. Mandor dan Sales tidak.
INSERT IGNORE INTO `role_permission` (`company_id`, `role_id`, `permission_id`)
SELECT c.`id`, r.`id`, p.`id`
FROM `company` c CROSS JOIN `role` r CROSS JOIN `permission` p
WHERE r.`code` IN ('super_admin', 'owner', 'project_manager')
  AND p.`code` IN ('cost.finance.view', 'cost.finance.manage');
