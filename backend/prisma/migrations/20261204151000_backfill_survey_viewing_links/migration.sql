-- Recover schedules created by the first survey-transition release.
-- Only audit rows that explicitly recorded a Viewing ID are safe to link.
UPDATE `viewing` AS `viewing`
INNER JOIN `audit_log` AS `audit_log`
  ON JSON_UNQUOTE(JSON_EXTRACT(`audit_log`.`changes`, '$.viewingId')) = `viewing`.`id`
LEFT JOIN `audit_log` AS `newer_audit_log`
  ON `newer_audit_log`.`entity_type` = 'lead'
  AND `newer_audit_log`.`action` = 'stage_changed'
  AND `newer_audit_log`.`entity_id` = `audit_log`.`entity_id`
  AND JSON_UNQUOTE(JSON_EXTRACT(`newer_audit_log`.`changes`, '$.stageId.new')) = JSON_UNQUOTE(JSON_EXTRACT(`audit_log`.`changes`, '$.stageId.new'))
  AND JSON_UNQUOTE(JSON_EXTRACT(`newer_audit_log`.`changes`, '$.viewingId')) IS NOT NULL
  AND (
    `newer_audit_log`.`created_at` > `audit_log`.`created_at`
    OR (`newer_audit_log`.`created_at` = `audit_log`.`created_at` AND `newer_audit_log`.`id` > `audit_log`.`id`)
  )
LEFT JOIN `viewing` AS `linked_viewing`
  ON `linked_viewing`.`lead_id` = `audit_log`.`entity_id`
  AND `linked_viewing`.`survey_stage_id` = JSON_UNQUOTE(JSON_EXTRACT(`audit_log`.`changes`, '$.stageId.new'))
SET
  `viewing`.`lead_id` = `audit_log`.`entity_id`,
  `viewing`.`survey_stage_id` = JSON_UNQUOTE(JSON_EXTRACT(`audit_log`.`changes`, '$.stageId.new'))
WHERE `viewing`.`lead_id` IS NULL
  AND `viewing`.`survey_stage_id` IS NULL
  AND `audit_log`.`entity_type` = 'lead'
  AND `audit_log`.`action` = 'stage_changed'
  AND `newer_audit_log`.`id` IS NULL
  AND `linked_viewing`.`id` IS NULL
  AND JSON_UNQUOTE(JSON_EXTRACT(`audit_log`.`changes`, '$.viewingId')) IS NOT NULL
  AND JSON_UNQUOTE(JSON_EXTRACT(`audit_log`.`changes`, '$.stageId.new')) IS NOT NULL;
