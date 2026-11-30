-- Domain names are identifiers within their owning scope. These constraints
-- also protect against two concurrent requests passing application validation.
CREATE UNIQUE INDEX `stage_company_id_entity_type_name_key` ON `stage`(`company_id`, `entity_type`, `name`);
CREATE UNIQUE INDEX `status_company_id_type_name_key` ON `status`(`company_id`, `type`, `name`);
CREATE UNIQUE INDEX `source_company_id_type_name_key` ON `source`(`company_id`, `type`, `name`);
CREATE UNIQUE INDEX `product_variants_product_id_name_key` ON `product_variants`(`product_id`, `name`);
