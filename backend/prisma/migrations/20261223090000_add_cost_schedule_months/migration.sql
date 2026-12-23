-- Schedule Timeline: target persentase pekerjaan per bulan. Rincian mingguan di bulan itu tidak boleh melebihinya.
-- Hanya menambah tabel; jadwal mingguan yang sudah ada tidak berubah.

-- CreateTable
CREATE TABLE `cost_schedule_months` (
    `id` VARCHAR(36) NOT NULL,
    `wbs_item_id` VARCHAR(36) NOT NULL,
    `month` DATE NOT NULL,
    `percent` DECIMAL(5, 2) NOT NULL DEFAULT 0,
    `updated_by_id` VARCHAR(36) NULL,
    `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updated_at` DATETIME(6) NOT NULL,

    INDEX `cost_schedule_months_updated_by_id_idx`(`updated_by_id`),
    UNIQUE INDEX `cost_schedule_months_wbs_item_id_month_key`(`wbs_item_id`, `month`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `cost_schedule_months` ADD CONSTRAINT `cost_schedule_months_wbs_item_id_fkey` FOREIGN KEY (`wbs_item_id`) REFERENCES `cost_wbs_items`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_schedule_months` ADD CONSTRAINT `cost_schedule_months_updated_by_id_fkey` FOREIGN KEY (`updated_by_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
