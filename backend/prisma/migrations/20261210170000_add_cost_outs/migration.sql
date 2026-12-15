-- CreateTable
CREATE TABLE `cost_outs` (
    `id` VARCHAR(36) NOT NULL,
    `project_id` VARCHAR(36) NOT NULL,
    `wbs_item_id` VARCHAR(36) NOT NULL,
    `vendor_id` VARCHAR(36) NOT NULL,
    `activity_name` VARCHAR(150) NOT NULL,
    `transaction_date` DATE NOT NULL,
    `total_amount` DECIMAL(18, 2) NOT NULL,
    `status` ENUM('PENDING', 'IN_REVIEW', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `nota_file_name` VARCHAR(255) NOT NULL,
    `nota_file_url` VARCHAR(1024) NOT NULL,
    `nota_file_type` VARCHAR(100) NOT NULL,
    `payment_proof_file_name` VARCHAR(255) NULL,
    `payment_proof_file_url` VARCHAR(1024) NULL,
    `payment_proof_file_type` VARCHAR(100) NULL,
    `submitted_by_id` VARCHAR(36) NULL,
    `reviewed_by_id` VARCHAR(36) NULL,
    `reviewed_at` DATETIME(6) NULL,
    `rejection_reason` TEXT NULL,
    `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updated_at` DATETIME(6) NOT NULL,

    INDEX `cost_outs_project_id_status_idx`(`project_id`, `status`),
    INDEX `cost_outs_project_id_transaction_date_idx`(`project_id`, `transaction_date`),
    INDEX `cost_outs_wbs_item_id_idx`(`wbs_item_id`),
    INDEX `cost_outs_vendor_id_idx`(`vendor_id`),
    INDEX `cost_outs_submitted_by_id_idx`(`submitted_by_id`),
    INDEX `cost_outs_reviewed_by_id_idx`(`reviewed_by_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cost_out_items` (
    `id` VARCHAR(36) NOT NULL,
    `cost_out_id` VARCHAR(36) NOT NULL,
    `category_id` VARCHAR(36) NOT NULL,
    `description` VARCHAR(191) NOT NULL,
    `unit_cost` DECIMAL(18, 2) NOT NULL,
    `quantity` DECIMAL(18, 3) NOT NULL,
    `total` DECIMAL(18, 2) NOT NULL,

    INDEX `cost_out_items_cost_out_id_idx`(`cost_out_id`),
    INDEX `cost_out_items_category_id_idx`(`category_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `cost_outs` ADD CONSTRAINT `cost_outs_project_id_fkey` FOREIGN KEY (`project_id`) REFERENCES `cost_projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_outs` ADD CONSTRAINT `cost_outs_wbs_item_id_fkey` FOREIGN KEY (`wbs_item_id`) REFERENCES `cost_wbs_items`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_outs` ADD CONSTRAINT `cost_outs_vendor_id_fkey` FOREIGN KEY (`vendor_id`) REFERENCES `cost_vendors`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_outs` ADD CONSTRAINT `cost_outs_submitted_by_id_fkey` FOREIGN KEY (`submitted_by_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_outs` ADD CONSTRAINT `cost_outs_reviewed_by_id_fkey` FOREIGN KEY (`reviewed_by_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_out_items` ADD CONSTRAINT `cost_out_items_cost_out_id_fkey` FOREIGN KEY (`cost_out_id`) REFERENCES `cost_outs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_out_items` ADD CONSTRAINT `cost_out_items_category_id_fkey` FOREIGN KEY (`category_id`) REFERENCES `cost_categories`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
