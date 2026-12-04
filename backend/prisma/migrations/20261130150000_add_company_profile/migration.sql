-- Identitas dan status company. Company lama tetap Active.
ALTER TABLE `company`
  ADD COLUMN `email` VARCHAR(255) NULL,
  ADD COLUMN `phone` VARCHAR(30) NULL,
  ADD COLUMN `logo_url` TEXT NULL,
  ADD COLUMN `is_active` BOOLEAN NOT NULL DEFAULT true;
