-- Schedule Timeline: persentase volume pekerjaan WBS paling bawah per minggu (Senin).
-- Hanya menambah tabel dan memperjelas deskripsi permission perencanaan; data proyek tidak berubah.

-- CreateTable
CREATE TABLE `cost_schedule_weeks` (
    `id` VARCHAR(36) NOT NULL,
    `wbs_item_id` VARCHAR(36) NOT NULL,
    `week_start` DATE NOT NULL,
    `percent` DECIMAL(5, 2) NOT NULL DEFAULT 0,
    `updated_by_id` VARCHAR(36) NULL,
    `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updated_at` DATETIME(6) NOT NULL,

    INDEX `cost_schedule_weeks_updated_by_id_idx`(`updated_by_id`),
    UNIQUE INDEX `cost_schedule_weeks_wbs_item_id_week_start_key`(`wbs_item_id`, `week_start`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `cost_schedule_weeks` ADD CONSTRAINT `cost_schedule_weeks_wbs_item_id_fkey` FOREIGN KEY (`wbs_item_id`) REFERENCES `cost_wbs_items`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_schedule_weeks` ADD CONSTRAINT `cost_schedule_weeks_updated_by_id_fkey` FOREIGN KEY (`updated_by_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- Deskripsi sama dengan backend/src/usecases/auth/defaultRolePermissions.ts
UPDATE `permission` SET `description` = 'Melihat WBS, RAB, jadwal, dan termin proyek.' WHERE `code` = 'cost.planning.view';
UPDATE `permission` SET `description` = 'Mengelola WBS, RAB, jadwal, termin, dan alokasi volume.' WHERE `code` = 'cost.planning.manage';
