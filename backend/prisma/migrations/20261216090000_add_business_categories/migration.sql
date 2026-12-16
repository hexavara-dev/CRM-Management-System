-- Kategori bisnis: setiap kategori punya satu company template (is_template = true) yang
-- konfigurasinya disalin ke company baru. Hanya menambah tabel/kolom; data lama tidak berubah.

-- Company: kategori asal & penanda company template.
ALTER TABLE `company` ADD COLUMN `business_category_id` VARCHAR(36) NULL,
    ADD COLUMN `is_template` BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE `business_category` (
    `id` VARCHAR(36) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `description` VARCHAR(255) NULL,
    `template_company_id` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updated_at` DATETIME(6) NOT NULL,

    UNIQUE INDEX `business_category_name_key`(`name`),
    UNIQUE INDEX `business_category_template_company_id_key`(`template_company_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE INDEX `company_business_category_id_idx` ON `company`(`business_category_id`);

-- Kategori dihapus → company pemakai menjadi tanpa kategori.
ALTER TABLE `company` ADD CONSTRAINT `company_business_category_id_fkey` FOREIGN KEY (`business_category_id`) REFERENCES `business_category`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- Company template dihapus → kategorinya ikut terhapus.
ALTER TABLE `business_category` ADD CONSTRAINT `business_category_template_company_id_fkey` FOREIGN KEY (`template_company_id`) REFERENCES `company`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
