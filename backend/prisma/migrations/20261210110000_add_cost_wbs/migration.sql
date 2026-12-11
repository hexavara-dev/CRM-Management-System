-- CreateTable
CREATE TABLE `cost_wbs_items` (
    `id` VARCHAR(36) NOT NULL,
    `project_id` VARCHAR(36) NOT NULL,
    `parent_id` VARCHAR(36) NULL,
    `description` VARCHAR(500) NOT NULL,
    `volume` DECIMAL(18, 3) NOT NULL DEFAULT 0,
    `unit` VARCHAR(20) NULL,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `created_by_id` VARCHAR(36) NULL,
    `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updated_at` DATETIME(6) NOT NULL,

    INDEX `cost_wbs_items_project_id_parent_id_sort_order_idx`(`project_id`, `parent_id`, `sort_order`),
    INDEX `cost_wbs_items_parent_id_idx`(`parent_id`),
    INDEX `cost_wbs_items_created_by_id_idx`(`created_by_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cost_wbs_costs` (
    `id` VARCHAR(36) NOT NULL,
    `wbs_item_id` VARCHAR(36) NOT NULL,
    `category_id` VARCHAR(36) NOT NULL,
    `unit_cost` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `updated_at` DATETIME(6) NOT NULL,

    INDEX `cost_wbs_costs_category_id_idx`(`category_id`),
    UNIQUE INDEX `cost_wbs_costs_wbs_item_id_category_id_key`(`wbs_item_id`, `category_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `cost_wbs_items` ADD CONSTRAINT `cost_wbs_items_project_id_fkey` FOREIGN KEY (`project_id`) REFERENCES `cost_projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_wbs_items` ADD CONSTRAINT `cost_wbs_items_parent_id_fkey` FOREIGN KEY (`parent_id`) REFERENCES `cost_wbs_items`(`id`) ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE `cost_wbs_items` ADD CONSTRAINT `cost_wbs_items_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_wbs_costs` ADD CONSTRAINT `cost_wbs_costs_wbs_item_id_fkey` FOREIGN KEY (`wbs_item_id`) REFERENCES `cost_wbs_items`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_wbs_costs` ADD CONSTRAINT `cost_wbs_costs_category_id_fkey` FOREIGN KEY (`category_id`) REFERENCES `cost_categories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
