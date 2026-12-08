-- Ensure existing tenants can create deals even if they predate Deal status defaults.
-- Promote their existing Open status when available; otherwise create it.
UPDATE `status` s
JOIN `company` c ON c.`id` = s.`company_id`
LEFT JOIN `status` d
  ON d.`company_id` = s.`company_id`
  AND d.`type` = 'deal'
  AND d.`default_guard` = 'deal'
SET
  s.`is_default_status` = TRUE,
  s.`default_guard` = 'deal',
  s.`is_system_status` = TRUE
WHERE s.`type` = 'deal'
  AND s.`name` = 'Open'
  AND d.`id` IS NULL;

INSERT INTO `status` (
  `id`, `company_id`, `name`, `priority`, `color`, `type`,
  `is_default_status`, `is_closing_status`, `is_failed_status`,
  `is_system_status`, `default_guard`, `closing_guard`
)
SELECT
  UUID(), c.`id`, 'Open', 1, NULL, 'deal', TRUE, FALSE, FALSE,
  TRUE, 'deal', NULL
FROM `company` c
LEFT JOIN `status` d
  ON d.`company_id` = c.`id`
  AND d.`type` = 'deal'
  AND d.`default_guard` = 'deal'
WHERE d.`id` IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM `status` named
    WHERE named.`company_id` = c.`id`
      AND named.`type` = 'deal'
      AND named.`name` = 'Open'
  );
