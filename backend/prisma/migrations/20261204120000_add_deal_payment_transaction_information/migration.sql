-- Payment stages are named by users; OTHER retains the category for custom stages.
ALTER TABLE `deal_payments`
  MODIFY COLUMN `type` ENUM('ITJ', 'DP', 'SETTLEMENT', 'OTHER') NOT NULL;

ALTER TABLE `deal_payments`
  ADD COLUMN `stage_name` VARCHAR(150) NOT NULL DEFAULT 'Tahap Pembayaran' AFTER `type`,
  ADD COLUMN `evidence_file_name` VARCHAR(255) NULL AFTER `paid_at`,
  ADD COLUMN `evidence_file_url` TEXT NULL AFTER `evidence_file_name`,
  ADD COLUMN `evidence_file_type` VARCHAR(150) NULL AFTER `evidence_file_url`;
