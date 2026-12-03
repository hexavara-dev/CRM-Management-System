-- Berkas presentasi per project. Project lama tetap tanpa presentasi (NULL).
ALTER TABLE `products`
  ADD COLUMN `presentation_url` TEXT NULL,
  ADD COLUMN `presentation_name` VARCHAR(255) NULL,
  ADD COLUMN `presentation_type` VARCHAR(100) NULL;
