-- Schedule Timeline memakai minggu kalender per bulan: minggu Senin–Minggu dipotong di pergantian bulan,
-- jadi kuncinya Senin atau tanggal 1 bulan. Jadwal lama pada minggu lintas bulan dibagi sebanding jumlah
-- hari (dalam tanggal proyek) ke bagian bulan pertama dan bulan berikutnya; total per pekerjaan tetap sama.

CREATE TEMPORARY TABLE `tmp_cost_schedule_split` AS
SELECT
    w.`id`,
    w.`wbs_item_id`,
    w.`updated_by_id`,
    w.`percent`,
    DATE_ADD(LAST_DAY(w.`week_start`), INTERVAL 1 DAY) AS `next_start`,
    DATEDIFF(LEAST(LAST_DAY(w.`week_start`), p.`end_date`), GREATEST(w.`week_start`, p.`start_date`)) + 1 AS `days_before`,
    DATEDIFF(LEAST(DATE_ADD(w.`week_start`, INTERVAL 6 DAY), p.`end_date`), GREATEST(DATE_ADD(LAST_DAY(w.`week_start`), INTERVAL 1 DAY), p.`start_date`)) + 1 AS `days_after`
FROM `cost_schedule_weeks` w
JOIN `cost_wbs_items` i ON i.`id` = w.`wbs_item_id`
JOIN `cost_projects` p ON p.`id` = i.`project_id`
WHERE MONTH(w.`week_start`) <> MONTH(DATE_ADD(w.`week_start`, INTERVAL 6 DAY));

-- Minggu yang hari proyeknya hanya ada di bulan berikutnya: pindahkan utuh.
UPDATE `cost_schedule_weeks` w
JOIN `tmp_cost_schedule_split` s ON s.`id` = w.`id`
SET w.`week_start` = s.`next_start`
WHERE s.`days_before` <= 0;

-- Minggu yang hari proyeknya ada di dua bulan: bagian bulan berikutnya jadi baris baru.
INSERT INTO `cost_schedule_weeks` (`id`, `wbs_item_id`, `week_start`, `percent`, `updated_by_id`, `created_at`, `updated_at`)
SELECT
    UUID(),
    s.`wbs_item_id`,
    s.`next_start`,
    s.`percent` - ROUND(s.`percent` * s.`days_before` / (s.`days_before` + s.`days_after`), 2),
    s.`updated_by_id`,
    CURRENT_TIMESTAMP(6),
    CURRENT_TIMESTAMP(6)
FROM `tmp_cost_schedule_split` s
WHERE s.`days_before` > 0 AND s.`days_after` > 0;

UPDATE `cost_schedule_weeks` w
JOIN `tmp_cost_schedule_split` s ON s.`id` = w.`id`
SET w.`percent` = ROUND(s.`percent` * s.`days_before` / (s.`days_before` + s.`days_after`), 2)
WHERE s.`days_before` > 0 AND s.`days_after` > 0;

DROP TEMPORARY TABLE `tmp_cost_schedule_split`;
