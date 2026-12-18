-- Jenis anggaran proyek: RAP (default, perilaku lama) atau RAB dengan margin (%).
-- Hanya menambah kolom; proyek lama otomatis menjadi RAP dengan margin 0.

-- AlterTable
ALTER TABLE `cost_projects` ADD COLUMN `budget_type` ENUM('RAP', 'RAB') NOT NULL DEFAULT 'RAP',
    ADD COLUMN `margin_percent` DECIMAL(5, 2) NOT NULL DEFAULT 0;
