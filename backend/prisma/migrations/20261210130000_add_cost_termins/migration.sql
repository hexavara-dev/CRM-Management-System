-- CreateTable
CREATE TABLE `cost_termins` (
    `id` VARCHAR(36) NOT NULL,
    `project_id` VARCHAR(36) NOT NULL,
    `category` ENUM('TERMIN', 'ADENDUM') NOT NULL DEFAULT 'TERMIN',
    `sequence` INTEGER NOT NULL DEFAULT 0,
    `description` VARCHAR(255) NULL,
    `nominal` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `progress_percent` DECIMAL(5, 2) NULL,
    `created_by_id` VARCHAR(36) NULL,
    `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updated_at` DATETIME(6) NOT NULL,

    INDEX `cost_termins_project_id_category_sequence_idx`(`project_id`, `category`, `sequence`),
    INDEX `cost_termins_created_by_id_idx`(`created_by_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cost_termin_allocations` (
    `id` VARCHAR(36) NOT NULL,
    `termin_id` VARCHAR(36) NOT NULL,
    `wbs_item_id` VARCHAR(36) NOT NULL,
    `volume` DECIMAL(18, 3) NOT NULL,
    `updated_at` DATETIME(6) NOT NULL,

    INDEX `cost_termin_allocations_wbs_item_id_idx`(`wbs_item_id`),
    UNIQUE INDEX `cost_termin_allocations_termin_id_wbs_item_id_key`(`termin_id`, `wbs_item_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `cost_termins` ADD CONSTRAINT `cost_termins_project_id_fkey` FOREIGN KEY (`project_id`) REFERENCES `cost_projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_termins` ADD CONSTRAINT `cost_termins_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_termin_allocations` ADD CONSTRAINT `cost_termin_allocations_termin_id_fkey` FOREIGN KEY (`termin_id`) REFERENCES `cost_termins`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_termin_allocations` ADD CONSTRAINT `cost_termin_allocations_wbs_item_id_fkey` FOREIGN KEY (`wbs_item_id`) REFERENCES `cost_wbs_items`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
