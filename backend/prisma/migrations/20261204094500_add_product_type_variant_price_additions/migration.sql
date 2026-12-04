CREATE TABLE `product_type_variant_price_additions` (
    `id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL,
    `product_type_variant_id` VARCHAR(36) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `type` ENUM('NOMINAL', 'PERCENTAGE') NOT NULL,
    `value` DECIMAL(16, 2) NOT NULL,
    `description` VARCHAR(255) NULL,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updated_at` DATETIME(6) NOT NULL,
    PRIMARY KEY (`id`),
    INDEX `ptvpa_company_variant_idx`(`company_id`, `product_type_variant_id`),
    INDEX `ptvpa_variant_sort_idx`(`product_type_variant_id`, `sort_order`),
    CONSTRAINT `ptvpa_company_fk` FOREIGN KEY (`company_id`) REFERENCES `company`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `ptvpa_variant_fk` FOREIGN KEY (`product_type_variant_id`) REFERENCES `product_type_variants`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
