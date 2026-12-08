CREATE TABLE `role` (
    `id` VARCHAR(36) NOT NULL,
    `code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `description` VARCHAR(255) NULL,
    `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `role_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `permission` (
    `id` VARCHAR(36) NOT NULL,
    `code` VARCHAR(100) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `module` VARCHAR(50) NOT NULL,
    `feature` VARCHAR(100) NOT NULL,
    `description` VARCHAR(255) NULL,
    `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `permission_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `role_permission` (
    `company_id` VARCHAR(36) NOT NULL,
    `role_id` VARCHAR(36) NOT NULL,
    `permission_id` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    PRIMARY KEY (`company_id`, `role_id`, `permission_id`),
    INDEX `role_permission_role_id_idx`(`role_id`),
    INDEX `role_permission_permission_id_idx`(`permission_id`),
    CONSTRAINT `role_permission_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `company`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `role_permission_role_id_fkey` FOREIGN KEY (`role_id`) REFERENCES `role`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `role_permission_permission_id_fkey` FOREIGN KEY (`permission_id`) REFERENCES `permission`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `user_permission` (
    `company_id` VARCHAR(36) NOT NULL,
    `user_id` VARCHAR(36) NOT NULL,
    `permission_id` VARCHAR(36) NOT NULL,
    `is_allowed` BOOLEAN NOT NULL,
    `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    PRIMARY KEY (`company_id`, `user_id`, `permission_id`),
    INDEX `user_permission_user_id_idx`(`user_id`),
    INDEX `user_permission_permission_id_idx`(`permission_id`),
    CONSTRAINT `user_permission_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `company`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `user_permission_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `user_permission_permission_id_fkey` FOREIGN KEY (`permission_id`) REFERENCES `permission`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `role` (`id`, `code`, `name`, `description`)
VALUES
    ('00000000-0000-4000-8000-000000000101', 'super_admin', 'Super Admin', 'Mengelola semua company dan user.'),
    ('00000000-0000-4000-8000-000000000102', 'owner', 'Admin Perusahaan', 'Mengelola data dan user dalam company sendiri.'),
    ('00000000-0000-4000-8000-000000000103', 'member', 'Sales', 'Mengelola pekerjaan sales sesuai penugasan.')
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`), `description` = VALUES(`description`);

INSERT INTO `permission` (`id`, `code`, `name`, `module`, `feature`, `description`)
VALUES
    ('00000000-0000-4000-8000-000000001001', 'users.view', 'Lihat User', 'User Management', 'Data Pengguna', 'Melihat user dalam scope yang diizinkan.'),
    ('00000000-0000-4000-8000-000000001002', 'users.create', 'Buat User', 'User Management', 'Data Pengguna', 'Membuat user baru.'),
    ('00000000-0000-4000-8000-000000001003', 'users.update', 'Ubah User', 'User Management', 'Data Pengguna', 'Mengubah data dan role user.'),
    ('00000000-0000-4000-8000-000000001004', 'users.delete', 'Hapus User', 'User Management', 'Data Pengguna', 'Menonaktifkan atau menghapus user.'),
    ('00000000-0000-4000-8000-000000001005', 'companies.view', 'Lihat Company', 'Company', 'Data Company', 'Melihat data company.'),
    ('00000000-0000-4000-8000-000000001006', 'companies.manage', 'Kelola Company', 'Company', 'Data Company', 'Membuat dan mengubah company.'),
    ('00000000-0000-4000-8000-000000001010', 'leads.view', 'Lihat Lead', 'CRM', 'Leads', 'Melihat lead dalam scope yang diizinkan.'),
    ('00000000-0000-4000-8000-000000001011', 'leads.create', 'Buat Lead', 'CRM', 'Leads', 'Membuat lead.'),
    ('00000000-0000-4000-8000-000000001012', 'leads.update', 'Ubah Lead', 'CRM', 'Leads', 'Mengubah lead dalam scope yang diizinkan.'),
    ('00000000-0000-4000-8000-000000001013', 'leads.delete', 'Hapus Lead', 'CRM', 'Leads', 'Menghapus atau mengarsipkan lead.'),
    ('00000000-0000-4000-8000-000000001014', 'leads.assign', 'Assign Lead', 'CRM', 'Leads', 'Menugaskan lead ke sales.'),
    ('00000000-0000-4000-8000-000000001020', 'deals.view', 'Lihat Deal', 'CRM', 'Deals', 'Melihat deal dalam scope yang diizinkan.'),
    ('00000000-0000-4000-8000-000000001021', 'deals.create', 'Buat Deal', 'CRM', 'Deals', 'Membuat deal.'),
    ('00000000-0000-4000-8000-000000001022', 'deals.update', 'Ubah Deal', 'CRM', 'Deals', 'Mengubah deal dalam scope yang diizinkan.'),
    ('00000000-0000-4000-8000-000000001023', 'deals.approve', 'Setujui Deal', 'CRM', 'Deals', 'Menyetujui perubahan deal tertentu.'),
    ('00000000-0000-4000-8000-000000001030', 'projects.view', 'Lihat Project', 'Product Management', 'Projects', 'Melihat project dan unit.'),
    ('00000000-0000-4000-8000-000000001031', 'projects.manage', 'Kelola Project', 'Product Management', 'Projects', 'Mengelola project, unit, dan harga.'),
    ('00000000-0000-4000-8000-000000001040', 'reservations.view', 'Lihat Reservasi', 'Availability & Reservation', 'Reservations', 'Melihat daftar dan detail reservasi.'),
    ('00000000-0000-4000-8000-000000001041', 'reservations.create', 'Buat Reservasi', 'Availability & Reservation', 'Reservations', 'Membuat reservasi unit.'),
    ('00000000-0000-4000-8000-000000001042', 'reservations.manage', 'Kelola Reservasi', 'Availability & Reservation', 'Reservations', 'Mengubah data, status, dan mengelola reservasi.'),
    ('00000000-0000-4000-8000-000000001043', 'availability.view', 'Lihat Availability', 'Availability & Reservation', 'Availability', 'Melihat ketersediaan project, hierarchy, unit, dan harga jual.'),
    ('00000000-0000-4000-8000-000000001050', 'settings.view', 'Lihat Konfigurasi', 'Settings', 'Konfigurasi', 'Melihat konfigurasi CRM.'),
    ('00000000-0000-4000-8000-000000001051', 'settings.manage', 'Kelola Konfigurasi', 'Settings', 'Konfigurasi', 'Mengubah konfigurasi CRM.')
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`), `module` = VALUES(`module`), `feature` = VALUES(`feature`), `description` = VALUES(`description`);

INSERT IGNORE INTO `role_permission` (`company_id`, `role_id`, `permission_id`)
SELECT c.`id`, r.`id`, p.`id`
FROM `company` c CROSS JOIN `role` r CROSS JOIN `permission` p
WHERE r.`code` = 'super_admin';

INSERT IGNORE INTO `role_permission` (`company_id`, `role_id`, `permission_id`)
SELECT c.`id`, r.`id`, p.`id`
FROM `company` c CROSS JOIN `role` r CROSS JOIN `permission` p
WHERE r.`code` = 'owner';

INSERT IGNORE INTO `role_permission` (`company_id`, `role_id`, `permission_id`)
SELECT c.`id`, r.`id`, p.`id`
FROM `company` c CROSS JOIN `role` r CROSS JOIN `permission` p
WHERE r.`code` = 'member' AND p.`code` IN (
    'users.view', 'leads.view', 'leads.create', 'leads.update',
    'deals.view', 'deals.create', 'deals.update',
    'projects.view', 'reservations.view', 'reservations.create'
);
