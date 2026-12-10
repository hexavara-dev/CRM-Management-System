-- AlterTable
ALTER TABLE `reservations` ADD COLUMN `lead_id` VARCHAR(36) NULL;

-- CreateIndex
CREATE INDEX `reservations_lead_id_idx` ON `reservations`(`lead_id`);

-- AddForeignKey
ALTER TABLE `reservations` ADD CONSTRAINT `reservations_lead_id_fkey` FOREIGN KEY (`lead_id`) REFERENCES `lead`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
