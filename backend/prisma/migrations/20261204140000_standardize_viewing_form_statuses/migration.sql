-- Empat status ini adalah pilihan manual di form Visit. Status lama tetap
-- dipertahankan untuk histori, tetapi tidak lagi menjadi default/outcome aktif.
INSERT INTO `status` (
    `id`, `company_id`, `name`, `priority`, `color`, `type`,
    `is_default_status`, `is_closing_status`, `is_failed_status`, `is_system_status`,
    `default_guard`, `closing_guard`
)
SELECT UUID(), `id`, 'Terjadwal', 1, '#1980C0', 'viewing', false, false, false, false, NULL, NULL
FROM `company`
WHERE NOT EXISTS (
    SELECT 1 FROM `status` WHERE `status`.`company_id` = `company`.`id` AND `type` = 'viewing' AND `name` = 'Terjadwal'
);

INSERT INTO `status` (
    `id`, `company_id`, `name`, `priority`, `color`, `type`,
    `is_default_status`, `is_closing_status`, `is_failed_status`, `is_system_status`,
    `default_guard`, `closing_guard`
)
SELECT UUID(), `id`, 'Reschedule', 2, '#475467', 'viewing', false, false, false, false, NULL, NULL
FROM `company`
WHERE NOT EXISTS (
    SELECT 1 FROM `status` WHERE `status`.`company_id` = `company`.`id` AND `type` = 'viewing' AND `name` = 'Reschedule'
);

INSERT INTO `status` (
    `id`, `company_id`, `name`, `priority`, `color`, `type`,
    `is_default_status`, `is_closing_status`, `is_failed_status`, `is_system_status`,
    `default_guard`, `closing_guard`
)
SELECT UUID(), `id`, 'Selesai', 3, '#16A34A', 'viewing', false, false, false, false, NULL, NULL
FROM `company`
WHERE NOT EXISTS (
    SELECT 1 FROM `status` WHERE `status`.`company_id` = `company`.`id` AND `type` = 'viewing' AND `name` = 'Selesai'
);

INSERT INTO `status` (
    `id`, `company_id`, `name`, `priority`, `color`, `type`,
    `is_default_status`, `is_closing_status`, `is_failed_status`, `is_system_status`,
    `default_guard`, `closing_guard`
)
SELECT UUID(), `id`, 'Dibatalkan', 4, '#D64545', 'viewing', false, false, false, false, NULL, NULL
FROM `company`
WHERE NOT EXISTS (
    SELECT 1 FROM `status` WHERE `status`.`company_id` = `company`.`id` AND `type` = 'viewing' AND `name` = 'Dibatalkan'
);

UPDATE `status`
SET `is_default_status` = false, `default_guard` = NULL
WHERE `type` = 'viewing' AND `is_default_status` = true;

UPDATE `status`
SET `is_closing_status` = false, `closing_guard` = NULL
WHERE `type` = 'viewing' AND `is_closing_status` = true;

UPDATE `status`
SET `is_failed_status` = false
WHERE `type` = 'viewing' AND `is_failed_status` = true;

UPDATE `status`
SET
    `priority` = CASE `name`
        WHEN 'Terjadwal' THEN 1
        WHEN 'Reschedule' THEN 2
        WHEN 'Selesai' THEN 3
        WHEN 'Dibatalkan' THEN 4
    END,
    `color` = CASE `name`
        WHEN 'Terjadwal' THEN '#1980C0'
        WHEN 'Reschedule' THEN '#475467'
        WHEN 'Selesai' THEN '#16A34A'
        WHEN 'Dibatalkan' THEN '#D64545'
    END,
    `is_default_status` = `name` = 'Terjadwal',
    `default_guard` = CASE WHEN `name` = 'Terjadwal' THEN 'viewing' ELSE NULL END,
    `is_closing_status` = `name` = 'Selesai',
    `closing_guard` = CASE WHEN `name` = 'Selesai' THEN 'viewing' ELSE NULL END,
    `is_failed_status` = `name` = 'Dibatalkan',
    `is_system_status` = false
WHERE `type` = 'viewing' AND `name` IN ('Terjadwal', 'Reschedule', 'Selesai', 'Dibatalkan');
