-- Form Template Deals: tabel template form dipakai bersama Lead dan Deal (kolom entity_type).
-- Hanya menambah kolom/index; template lama otomatis menjadi 'lead'.

-- AlterTable
ALTER TABLE `lead_form_templates` ADD COLUMN `entity_type` VARCHAR(10) NOT NULL DEFAULT 'lead';

-- Nama dan default kini unik per company per entity. Index baru dibuat lebih dulu agar
-- foreign key company_id tetap memiliki index saat index lama dilepas.
CREATE UNIQUE INDEX `lead_form_templates_company_id_entity_type_name_key` ON `lead_form_templates`(`company_id`, `entity_type`, `name`);
CREATE UNIQUE INDEX `lead_form_templates_company_id_entity_type_default_guard_key` ON `lead_form_templates`(`company_id`, `entity_type`, `default_guard`);
DROP INDEX `lead_form_templates_company_id_name_key` ON `lead_form_templates`;
DROP INDEX `lead_form_templates_company_id_default_guard_key` ON `lead_form_templates`;

-- AlterTable: Deal tersimpan di tabel lead; kolom terpisah dari form Lead.
ALTER TABLE `lead` ADD COLUMN `deal_form_template_version_id` VARCHAR(36) NULL,
    ADD COLUMN `deal_custom_values` JSON NULL;

-- CreateIndex
CREATE INDEX `lead_deal_form_template_version_id_idx` ON `lead`(`deal_form_template_version_id`);

-- AddForeignKey
ALTER TABLE `lead` ADD CONSTRAINT `lead_deal_form_template_version_id_fkey` FOREIGN KEY (`deal_form_template_version_id`) REFERENCES `lead_form_template_versions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
