-- Tanggal aktivitas Deal (sama dengan lead_activity.activity_date) dan tautan evidence ke aktivitas Deal.
ALTER TABLE `deal_activity` ADD COLUMN `activity_date` DATETIME(6) NULL;

ALTER TABLE `attachment` ADD COLUMN `deal_activity_id` VARCHAR(36) NULL;

ALTER TABLE `attachment`
    ADD CONSTRAINT `attachment_deal_activity_id_fkey` FOREIGN KEY (`deal_activity_id`) REFERENCES `deal_activity`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
