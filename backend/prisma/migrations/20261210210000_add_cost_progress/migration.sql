-- CreateTable
CREATE TABLE `cost_progress_reports` (
    `id` VARCHAR(36) NOT NULL,
    `project_id` VARCHAR(36) NOT NULL,
    `wbs_item_id` VARCHAR(36) NOT NULL,
    `report_date` DATE NOT NULL,
    `volume` DECIMAL(18, 3) NOT NULL,
    `description` VARCHAR(500) NOT NULL,
    `reported_by_id` VARCHAR(36) NULL,
    `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    INDEX `cost_progress_reports_project_id_report_date_idx`(`project_id`, `report_date`),
    INDEX `cost_progress_reports_wbs_item_id_idx`(`wbs_item_id`),
    INDEX `cost_progress_reports_reported_by_id_idx`(`reported_by_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cost_progress_photos` (
    `id` VARCHAR(36) NOT NULL,
    `report_id` VARCHAR(36) NOT NULL,
    `file_name` VARCHAR(255) NOT NULL,
    `file_url` VARCHAR(1024) NOT NULL,
    `file_type` VARCHAR(100) NOT NULL,
    `sort_order` INTEGER NOT NULL DEFAULT 0,

    INDEX `cost_progress_photos_report_id_idx`(`report_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `cost_progress_reports` ADD CONSTRAINT `cost_progress_reports_project_id_fkey` FOREIGN KEY (`project_id`) REFERENCES `cost_projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_progress_reports` ADD CONSTRAINT `cost_progress_reports_wbs_item_id_fkey` FOREIGN KEY (`wbs_item_id`) REFERENCES `cost_wbs_items`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_progress_reports` ADD CONSTRAINT `cost_progress_reports_reported_by_id_fkey` FOREIGN KEY (`reported_by_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_progress_photos` ADD CONSTRAINT `cost_progress_photos_report_id_fkey` FOREIGN KEY (`report_id`) REFERENCES `cost_progress_reports`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
