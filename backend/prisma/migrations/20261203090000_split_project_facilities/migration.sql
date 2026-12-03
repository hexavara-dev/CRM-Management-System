-- Expand phase: keep the legacy `attributes.source` data intact while the
-- application switches to these dedicated facility tables. This migration is
-- additive and copies existing facility IDs so clients keep stable references.
CREATE TABLE `project_facilities` (
    `id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `code` VARCHAR(100) NOT NULL,
    `icon_key` VARCHAR(50) NULL,
    `description` VARCHAR(255) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updated_at` DATETIME(6) NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE INDEX `project_facilities_company_id_code_key`(`company_id`, `code`),
    UNIQUE INDEX `project_facilities_company_id_name_key`(`company_id`, `name`),
    INDEX `project_facilities_company_id_is_active_idx`(`company_id`, `is_active`),
    CONSTRAINT `project_facilities_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `company`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `product_facilities` (
    `id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL,
    `product_id` VARCHAR(36) NOT NULL,
    `facility_id` VARCHAR(36) NOT NULL,
    `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updated_at` DATETIME(6) NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE INDEX `product_facilities_product_id_facility_id_key`(`product_id`, `facility_id`),
    INDEX `product_facilities_company_id_facility_id_idx`(`company_id`, `facility_id`),
    CONSTRAINT `product_facilities_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `company`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `product_facilities_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `product_facilities_facility_id_fkey` FOREIGN KEY (`facility_id`) REFERENCES `project_facilities`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Preserve facility IDs and metadata so existing project-edit clients do not
-- need a translation layer after this deployment.
INSERT INTO `project_facilities` (`id`, `company_id`, `name`, `code`, `icon_key`, `description`, `is_active`, `created_at`, `updated_at`)
SELECT `id`, `company_id`, `name`, `code`, `icon_key`, `description`, `is_active`, `created_at`, `updated_at`
FROM `attributes`
WHERE `source` = 'PROJECT';

-- A positive legacy value represented a selected facility. Grouping protects
-- the new unique relation from any historical duplicate pivot rows.
INSERT INTO `product_facilities` (`id`, `company_id`, `product_id`, `facility_id`, `created_at`, `updated_at`)
SELECT UUID(), MIN(`pa`.`company_id`), `pa`.`product_id`, `pa`.`attribute_id`, MIN(`pa`.`created_at`), MAX(`pa`.`updated_at`)
FROM `product_attributes` AS `pa`
INNER JOIN `project_facilities` AS `pf` ON `pf`.`id` = `pa`.`attribute_id` AND `pf`.`company_id` = `pa`.`company_id`
WHERE `pa`.`variant_id` IS NULL
  AND `pa`.`type_variant_id` IS NULL
  AND `pa`.`value` > 0
GROUP BY `pa`.`product_id`, `pa`.`attribute_id`;

-- Contract phase (drop `attributes.source` and obsolete PROJECT rows) must run
-- only after this application version is active on every production instance.
