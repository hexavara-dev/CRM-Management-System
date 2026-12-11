-- CreateTable
CREATE TABLE `cost_ins` (
    `id` VARCHAR(36) NOT NULL,
    `project_id` VARCHAR(36) NOT NULL,
    `category` ENUM('TERMIN', 'ADENDUM') NOT NULL DEFAULT 'TERMIN',
    `transaction_date` DATE NOT NULL,
    `description` VARCHAR(255) NOT NULL,
    `amount` DECIMAL(18, 2) NOT NULL,
    `proof_file_name` VARCHAR(255) NOT NULL,
    `proof_file_url` VARCHAR(1024) NOT NULL,
    `proof_file_type` VARCHAR(100) NOT NULL,
    `created_by_id` VARCHAR(36) NULL,
    `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    INDEX `cost_ins_project_id_transaction_date_idx`(`project_id`, `transaction_date`),
    INDEX `cost_ins_created_by_id_idx`(`created_by_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cost_in_allocations` (
    `id` VARCHAR(36) NOT NULL,
    `cost_in_id` VARCHAR(36) NOT NULL,
    `termin_id` VARCHAR(36) NOT NULL,
    `amount` DECIMAL(18, 2) NOT NULL,

    INDEX `cost_in_allocations_termin_id_idx`(`termin_id`),
    UNIQUE INDEX `cost_in_allocations_cost_in_id_termin_id_key`(`cost_in_id`, `termin_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `cost_ins` ADD CONSTRAINT `cost_ins_project_id_fkey` FOREIGN KEY (`project_id`) REFERENCES `cost_projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_ins` ADD CONSTRAINT `cost_ins_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_in_allocations` ADD CONSTRAINT `cost_in_allocations_cost_in_id_fkey` FOREIGN KEY (`cost_in_id`) REFERENCES `cost_ins`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_in_allocations` ADD CONSTRAINT `cost_in_allocations_termin_id_fkey` FOREIGN KEY (`termin_id`) REFERENCES `cost_termins`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
