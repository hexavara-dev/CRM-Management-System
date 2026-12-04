ALTER TABLE `viewing`
  ADD COLUMN `lead_id` VARCHAR(36) NULL,
  ADD COLUMN `survey_stage_id` VARCHAR(36) NULL;

CREATE UNIQUE INDEX `viewing_lead_id_survey_stage_id_key`
  ON `viewing`(`lead_id`, `survey_stage_id`);

CREATE INDEX `viewing_company_id_lead_id_idx`
  ON `viewing`(`company_id`, `lead_id`);

CREATE INDEX `viewing_company_id_survey_stage_id_idx`
  ON `viewing`(`company_id`, `survey_stage_id`);

ALTER TABLE `viewing`
  ADD CONSTRAINT `viewing_lead_id_fkey`
    FOREIGN KEY (`lead_id`) REFERENCES `lead`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `viewing_survey_stage_id_fkey`
    FOREIGN KEY (`survey_stage_id`) REFERENCES `stage`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE;
