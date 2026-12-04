-- A survey may target a concrete product unit while preserving the legacy location relation.
ALTER TABLE `viewing`
  ADD COLUMN `product_unit_id` VARCHAR(36) NULL;

CREATE INDEX `viewing_product_unit_id_idx` ON `viewing`(`product_unit_id`);

ALTER TABLE `viewing`
  ADD CONSTRAINT `viewing_product_unit_id_fkey`
  FOREIGN KEY (`product_unit_id`) REFERENCES `product_units`(`id`)
  ON DELETE SET NULL ON UPDATE CASCADE;

-- Keep the existing data, but make system survey statuses match the current workflow labels.
UPDATE `status` SET `name` = 'Terjadwal'
WHERE `type` = 'viewing' AND `is_system_status` = 1 AND `name` = 'direncanakan';

UPDATE `status` SET `name` = 'Reschedule'
WHERE `type` = 'viewing' AND `is_system_status` = 1 AND `name` = 'perlu reschedule';

UPDATE `status` SET `name` = 'Selesai'
WHERE `type` = 'viewing' AND `is_system_status` = 1 AND `name` = 'sudah visit';

UPDATE `status` SET `name` = 'Dibatalkan'
WHERE `type` = 'viewing' AND `is_system_status` = 1 AND `name` = 'gagal';
