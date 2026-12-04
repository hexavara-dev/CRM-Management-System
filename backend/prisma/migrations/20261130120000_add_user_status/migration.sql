-- Status user: Inactive tidak bisa login dan sesinya ditolak. Semua user lama tetap Active.
ALTER TABLE `user` ADD COLUMN `is_active` BOOLEAN NOT NULL DEFAULT true;
