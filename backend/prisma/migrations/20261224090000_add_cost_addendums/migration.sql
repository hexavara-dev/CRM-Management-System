-- Adendum kontrak dipisah dari termin: nomor, tanggal, poin perubahan, nilai kontrak setelah adendum, dan dokumen.
-- Termin berkategori ADENDUM yang belum menerima pemasukan Cost In dipindahkan ke tabel ini lalu dihapus dari termin;
-- yang sudah menerima pemasukan dibiarkan agar tetap tertagih.

-- CreateTable
CREATE TABLE `cost_addendums` (
    `id` VARCHAR(36) NOT NULL,
    `project_id` VARCHAR(36) NOT NULL,
    `sequence` INTEGER NOT NULL DEFAULT 0,
    `number` VARCHAR(50) NOT NULL,
    `date` DATE NOT NULL,
    `changes` JSON NOT NULL,
    `contract_value` DECIMAL(18, 2) NOT NULL,
    `document_file_name` VARCHAR(255) NULL,
    `document_file_url` VARCHAR(1024) NULL,
    `document_file_type` VARCHAR(100) NULL,
    `created_by_id` VARCHAR(36) NULL,
    `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updated_at` DATETIME(6) NOT NULL,

    INDEX `cost_addendums_project_id_date_sequence_idx`(`project_id`, `date`, `sequence`),
    INDEX `cost_addendums_created_by_id_idx`(`created_by_id`),
    UNIQUE INDEX `cost_addendums_project_id_number_key`(`project_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `cost_addendums` ADD CONSTRAINT `cost_addendums_project_id_fkey` FOREIGN KEY (`project_id`) REFERENCES `cost_projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_addendums` ADD CONSTRAINT `cost_addendums_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- Pindahkan adendum lama: nilai kontrak = anggaran + akumulasi nominal adendum sampai urutan itu.
CREATE TEMPORARY TABLE `tmp_cost_addendum_move` AS
SELECT
    t.`id`,
    t.`project_id`,
    t.`created_by_id`,
    t.`created_at`,
    COALESCE(NULLIF(TRIM(t.`description`), ''), 'Adendum') AS `change_text`,
    ROW_NUMBER() OVER (PARTITION BY t.`project_id` ORDER BY t.`sequence`, t.`created_at`) AS `seq`,
    p.`budget` + SUM(t.`nominal`) OVER (PARTITION BY t.`project_id` ORDER BY t.`sequence`, t.`created_at` ROWS UNBOUNDED PRECEDING) AS `value`
FROM `cost_termins` t
JOIN `cost_projects` p ON p.`id` = t.`project_id`
WHERE t.`category` = 'ADENDUM'
  AND NOT EXISTS (SELECT 1 FROM `cost_in_allocations` a WHERE a.`termin_id` = t.`id`);

INSERT INTO `cost_addendums` (`id`, `project_id`, `sequence`, `number`, `date`, `changes`, `contract_value`, `created_by_id`, `created_at`, `updated_at`)
SELECT
    UUID(),
    m.`project_id`,
    m.`seq`,
    CONCAT('ADD-', LPAD(m.`seq`, 3, '0')),
    DATE(m.`created_at`),
    JSON_ARRAY(m.`change_text`),
    m.`value`,
    m.`created_by_id`,
    m.`created_at`,
    CURRENT_TIMESTAMP(6)
FROM `tmp_cost_addendum_move` m;

DELETE t FROM `cost_termins` t JOIN `tmp_cost_addendum_move` m ON m.`id` = t.`id`;

DROP TEMPORARY TABLE `tmp_cost_addendum_move`;
