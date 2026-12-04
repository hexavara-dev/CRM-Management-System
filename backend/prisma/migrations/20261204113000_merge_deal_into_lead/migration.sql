-- Fail closed when legacy data violates the one-Deal-per-Lead contract.
CREATE TEMPORARY TABLE `_deal_lead_map` (
    `deal_id` VARCHAR(36) NOT NULL,
    `lead_id` VARCHAR(36) NOT NULL,
    PRIMARY KEY (`deal_id`),
    UNIQUE INDEX `_deal_lead_map_lead_id_key`(`lead_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `_deal_lead_map` (`deal_id`, `lead_id`)
SELECT `id`, `lead_id`
FROM `deal`;

ALTER TABLE `lead`
    ADD COLUMN `is_deal` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `legacy_deal_id` VARCHAR(36) NULL,
    ADD COLUMN `pre_deal_state` JSON NULL,
    ADD COLUMN `deal_ref_code` VARCHAR(80) NULL,
    ADD COLUMN `deal_type` VARCHAR(50) NULL,
    ADD COLUMN `deal_expected_amount` DECIMAL(14, 2) NULL,
    ADD COLUMN `deal_amount` DECIMAL(14, 2) NULL,
    ADD COLUMN `deal_currency` VARCHAR(3) NOT NULL DEFAULT 'USD',
    ADD COLUMN `deal_expected_closing_date` DATE NULL,
    ADD COLUMN `deal_closing_date` DATE NULL,
    ADD COLUMN `deal_lost_reason` TEXT NULL,
    ADD COLUMN `deal_lost_notes` TEXT NULL,
    ADD COLUMN `deal_unit_id` VARCHAR(36) NULL,
    ADD COLUMN `deal_unit_claimed` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `deal_payment_method` ENUM('CASH', 'KPR', 'KPR_SHARIA') NOT NULL DEFAULT 'CASH',
    ADD COLUMN `deal_bank_name` VARCHAR(150) NULL,
    ADD COLUMN `deal_notes` TEXT NULL,
    ADD COLUMN `deal_financing_bank_id` VARCHAR(36) NULL,
    ADD COLUMN `deal_created_at` DATETIME(6) NULL,
    ADD COLUMN `updated_at` DATETIME(6) NULL,
    ADD COLUMN `deal_confirmed_at` DATETIME(6) NULL,
    ADD COLUMN `deal_evidence_grandfathered_stage_ids` JSON NULL;

-- Preserve Lead pipeline fields before replacing them with the active Deal pipeline fields.
UPDATE `lead` AS `l`
INNER JOIN `deal` AS `d` ON `d`.`lead_id` = `l`.`id`
SET
    `l`.`pre_deal_state` = JSON_OBJECT(
        'assignedUserId', `l`.`assigned_user_id`,
        'sourceId', `l`.`sourceId`,
        'stageId', `l`.`stage_id`,
        'statusId', `l`.`status_id`,
        'type', `l`.`type`,
        'evidenceGrandfatheredStageIds', `l`.`evidence_grandfathered_stage_ids`
    ),
    `l`.`is_deal` = true,
    `l`.`legacy_deal_id` = `d`.`id`,
    `l`.`converted` = true,
    `l`.`converted_date` = COALESCE(`l`.`converted_date`, `d`.`created_at`),
    `l`.`assigned_user_id` = `d`.`assigned_user_id`,
    `l`.`stage_id` = `d`.`stage_id`,
    `l`.`status_id` = `d`.`status_id`,
    `l`.`sourceId` = `d`.`sourceId`,
    `l`.`deal_ref_code` = `d`.`ref_code`,
    `l`.`deal_type` = `d`.`deal_type`,
    `l`.`deal_expected_amount` = `d`.`expected_amount`,
    `l`.`deal_amount` = `d`.`amount`,
    `l`.`deal_currency` = `d`.`currency`,
    `l`.`deal_expected_closing_date` = `d`.`expected_closing_date`,
    `l`.`deal_closing_date` = `d`.`closing_date`,
    `l`.`deal_lost_reason` = `d`.`lost_reason`,
    `l`.`deal_lost_notes` = `d`.`lost_notes`,
    `l`.`deal_unit_id` = `d`.`unit_id`,
    `l`.`deal_unit_claimed` = `d`.`unit_claimed`,
    `l`.`deal_payment_method` = `d`.`payment_method`,
    `l`.`deal_bank_name` = `d`.`bank_name`,
    `l`.`deal_notes` = `d`.`notes`,
    `l`.`deal_financing_bank_id` = `d`.`financing_bank_id`,
    `l`.`deal_created_at` = `d`.`created_at`,
    `l`.`updated_at` = `d`.`updated_at`,
    `l`.`deal_confirmed_at` = `d`.`confirmed_at`,
    `l`.`deal_evidence_grandfathered_stage_ids` = `d`.`evidence_grandfathered_stage_ids`;

UPDATE `lead`
SET `updated_at` = COALESCE(`updated_at`, `created_at`);

ALTER TABLE `lead`
    MODIFY `updated_at` DATETIME(6) NOT NULL,
    ADD CONSTRAINT `lead_legacy_deal_id_key` UNIQUE (`legacy_deal_id`),
    ADD CONSTRAINT `lead_deal_ref_code_key` UNIQUE (`deal_ref_code`),
    ADD INDEX `lead_company_id_is_deal_deal_created_at_idx`(`company_id`, `is_deal`, `deal_created_at`),
    ADD INDEX `lead_company_id_deal_financing_bank_id_idx`(`company_id`, `deal_financing_bank_id`),
    ADD CONSTRAINT `lead_deal_unit_id_fkey` FOREIGN KEY (`deal_unit_id`) REFERENCES `product_units`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT `lead_deal_financing_bank_id_fkey` FOREIGN KEY (`deal_financing_bank_id`) REFERENCES `financing_banks`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `deal_activity` DROP FOREIGN KEY `deal_activity_deal_id_fkey`;
ALTER TABLE `deal_payments` DROP FOREIGN KEY `deal_payments_deal_id_fkey`;
ALTER TABLE `deal_lost_requests` DROP FOREIGN KEY `deal_lost_requests_deal_id_fkey`;
ALTER TABLE `attachment` DROP FOREIGN KEY `attachment_deal_id_fkey`;
ALTER TABLE `record` DROP FOREIGN KEY `record_deal_id_fkey`;

UPDATE `deal_activity` AS `child`
INNER JOIN `_deal_lead_map` AS `map` ON `map`.`deal_id` = `child`.`deal_id`
SET `child`.`deal_id` = `map`.`lead_id`;

UPDATE `deal_payments` AS `child`
INNER JOIN `_deal_lead_map` AS `map` ON `map`.`deal_id` = `child`.`deal_id`
SET `child`.`deal_id` = `map`.`lead_id`;

UPDATE `deal_lost_requests` AS `child`
INNER JOIN `_deal_lead_map` AS `map` ON `map`.`deal_id` = `child`.`deal_id`
SET `child`.`deal_id` = `map`.`lead_id`;

UPDATE `attachment` AS `child`
INNER JOIN `_deal_lead_map` AS `map` ON `map`.`deal_id` = `child`.`deal_id`
SET `child`.`deal_id` = `map`.`lead_id`;

UPDATE `record` AS `child`
INNER JOIN `_deal_lead_map` AS `map` ON `map`.`deal_id` = `child`.`deal_id`
SET `child`.`deal_id` = `map`.`lead_id`;

UPDATE `audit_log` AS `log`
INNER JOIN `_deal_lead_map` AS `map` ON `map`.`deal_id` = `log`.`entity_id`
SET `log`.`entity_id` = `map`.`lead_id`
WHERE `log`.`entity_type` = 'deal';

ALTER TABLE `deal_activity`
    ADD CONSTRAINT `deal_activity_deal_id_fkey` FOREIGN KEY (`deal_id`) REFERENCES `lead`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `deal_payments`
    ADD CONSTRAINT `deal_payments_deal_id_fkey` FOREIGN KEY (`deal_id`) REFERENCES `lead`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `deal_lost_requests`
    ADD CONSTRAINT `deal_lost_requests_deal_id_fkey` FOREIGN KEY (`deal_id`) REFERENCES `lead`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `attachment`
    ADD CONSTRAINT `attachment_deal_id_fkey` FOREIGN KEY (`deal_id`) REFERENCES `lead`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `record`
    ADD CONSTRAINT `record_deal_id_fkey` FOREIGN KEY (`deal_id`) REFERENCES `lead`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

DROP TABLE `deal`;
DROP TEMPORARY TABLE `_deal_lead_map`;
