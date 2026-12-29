-- Lengkapi status bawaan untuk company yang dibuat sebelum status Deal Won/Lost menjadi data bawaan
-- (migration 20261208130000 hanya melengkapi status Open). Berlaku untuk semua company, termasuk company
-- template kategori bisnis yang konfigurasinya disalin ke company baru.
-- Dicek berdasarkan tanda status, bukan nama: company yang sudah punya status Won/Lost/kunjungan dengan
-- nama lain tidak diubah. Status bernama sama yang belum bertanda dijadikan status bertanda; selain itu
-- status baru dibuat. Aman dijalankan pada data yang sudah lengkap.

-- deal: Won (is_closing_status)
UPDATE `status` s
LEFT JOIN `status` f
  ON f.`company_id` = s.`company_id`
  AND f.`type` = 'deal'
  AND f.`is_closing_status` = TRUE
SET
  s.`is_closing_status` = TRUE,
  s.`closing_guard` = 'deal',
  s.`is_system_status` = TRUE
WHERE s.`type` = 'deal'
  AND s.`name` = 'Won'
  AND s.`is_default_status` = FALSE AND s.`is_failed_status` = FALSE
  AND f.`id` IS NULL;

INSERT INTO `status` (
  `id`, `company_id`, `name`, `priority`, `color`, `type`,
  `is_default_status`, `is_closing_status`, `is_failed_status`,
  `is_system_status`, `default_guard`, `closing_guard`
)
SELECT
  UUID(), c.`id`, 'Won', 2, NULL, 'deal',
  FALSE, TRUE, FALSE,
  TRUE, NULL, 'deal'
FROM `company` c
WHERE NOT EXISTS (
    SELECT 1 FROM `status` f
    WHERE f.`company_id` = c.`id` AND f.`type` = 'deal' AND f.`is_closing_status` = TRUE
  )
  AND NOT EXISTS (
    SELECT 1 FROM `status` named
    WHERE named.`company_id` = c.`id` AND named.`type` = 'deal' AND named.`name` = 'Won'
  );

-- deal: Lost (is_failed_status)
UPDATE `status` s
LEFT JOIN `status` f
  ON f.`company_id` = s.`company_id`
  AND f.`type` = 'deal'
  AND f.`is_failed_status` = TRUE
SET
  s.`is_failed_status` = TRUE,
  s.`is_system_status` = TRUE
WHERE s.`type` = 'deal'
  AND s.`name` = 'Lost'
  AND s.`is_default_status` = FALSE AND s.`is_closing_status` = FALSE
  AND f.`id` IS NULL;

INSERT INTO `status` (
  `id`, `company_id`, `name`, `priority`, `color`, `type`,
  `is_default_status`, `is_closing_status`, `is_failed_status`,
  `is_system_status`, `default_guard`, `closing_guard`
)
SELECT
  UUID(), c.`id`, 'Lost', 3, NULL, 'deal',
  FALSE, FALSE, TRUE,
  TRUE, NULL, NULL
FROM `company` c
WHERE NOT EXISTS (
    SELECT 1 FROM `status` f
    WHERE f.`company_id` = c.`id` AND f.`type` = 'deal' AND f.`is_failed_status` = TRUE
  )
  AND NOT EXISTS (
    SELECT 1 FROM `status` named
    WHERE named.`company_id` = c.`id` AND named.`type` = 'deal' AND named.`name` = 'Lost'
  );

-- viewing: Terjadwal (is_default_status)
UPDATE `status` s
LEFT JOIN `status` f
  ON f.`company_id` = s.`company_id`
  AND f.`type` = 'viewing'
  AND f.`is_default_status` = TRUE
SET
  s.`is_default_status` = TRUE,
  s.`default_guard` = 'viewing',
  s.`is_system_status` = TRUE
WHERE s.`type` = 'viewing'
  AND s.`name` = 'Terjadwal'
  AND s.`is_closing_status` = FALSE AND s.`is_failed_status` = FALSE
  AND f.`id` IS NULL;

INSERT INTO `status` (
  `id`, `company_id`, `name`, `priority`, `color`, `type`,
  `is_default_status`, `is_closing_status`, `is_failed_status`,
  `is_system_status`, `default_guard`, `closing_guard`
)
SELECT
  UUID(), c.`id`, 'Terjadwal', 1, NULL, 'viewing',
  TRUE, FALSE, FALSE,
  TRUE, 'viewing', NULL
FROM `company` c
WHERE NOT EXISTS (
    SELECT 1 FROM `status` f
    WHERE f.`company_id` = c.`id` AND f.`type` = 'viewing' AND f.`is_default_status` = TRUE
  )
  AND NOT EXISTS (
    SELECT 1 FROM `status` named
    WHERE named.`company_id` = c.`id` AND named.`type` = 'viewing' AND named.`name` = 'Terjadwal'
  );

-- viewing: Selesai (is_closing_status)
UPDATE `status` s
LEFT JOIN `status` f
  ON f.`company_id` = s.`company_id`
  AND f.`type` = 'viewing'
  AND f.`is_closing_status` = TRUE
SET
  s.`is_closing_status` = TRUE,
  s.`closing_guard` = 'viewing',
  s.`is_system_status` = TRUE
WHERE s.`type` = 'viewing'
  AND s.`name` = 'Selesai'
  AND s.`is_default_status` = FALSE AND s.`is_failed_status` = FALSE
  AND f.`id` IS NULL;

INSERT INTO `status` (
  `id`, `company_id`, `name`, `priority`, `color`, `type`,
  `is_default_status`, `is_closing_status`, `is_failed_status`,
  `is_system_status`, `default_guard`, `closing_guard`
)
SELECT
  UUID(), c.`id`, 'Selesai', 3, NULL, 'viewing',
  FALSE, TRUE, FALSE,
  TRUE, NULL, 'viewing'
FROM `company` c
WHERE NOT EXISTS (
    SELECT 1 FROM `status` f
    WHERE f.`company_id` = c.`id` AND f.`type` = 'viewing' AND f.`is_closing_status` = TRUE
  )
  AND NOT EXISTS (
    SELECT 1 FROM `status` named
    WHERE named.`company_id` = c.`id` AND named.`type` = 'viewing' AND named.`name` = 'Selesai'
  );

-- viewing: Dibatalkan (is_failed_status)
UPDATE `status` s
LEFT JOIN `status` f
  ON f.`company_id` = s.`company_id`
  AND f.`type` = 'viewing'
  AND f.`is_failed_status` = TRUE
SET
  s.`is_failed_status` = TRUE,
  s.`is_system_status` = TRUE
WHERE s.`type` = 'viewing'
  AND s.`name` = 'Dibatalkan'
  AND s.`is_default_status` = FALSE AND s.`is_closing_status` = FALSE
  AND f.`id` IS NULL;

INSERT INTO `status` (
  `id`, `company_id`, `name`, `priority`, `color`, `type`,
  `is_default_status`, `is_closing_status`, `is_failed_status`,
  `is_system_status`, `default_guard`, `closing_guard`
)
SELECT
  UUID(), c.`id`, 'Dibatalkan', 4, NULL, 'viewing',
  FALSE, FALSE, TRUE,
  TRUE, NULL, NULL
FROM `company` c
WHERE NOT EXISTS (
    SELECT 1 FROM `status` f
    WHERE f.`company_id` = c.`id` AND f.`type` = 'viewing' AND f.`is_failed_status` = TRUE
  )
  AND NOT EXISTS (
    SELECT 1 FROM `status` named
    WHERE named.`company_id` = c.`id` AND named.`type` = 'viewing' AND named.`name` = 'Dibatalkan'
  );
