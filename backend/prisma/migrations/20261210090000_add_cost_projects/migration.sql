-- CreateTable
CREATE TABLE `cost_projects` (
    `id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `description` TEXT NULL,
    `location` VARCHAR(255) NULL,
    `budget` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `start_date` DATE NOT NULL,
    `end_date` DATE NOT NULL,
    `status` ENUM('ONGOING', 'FINISH', 'CLOSED', 'MAINTENANCE', 'CANCELED', 'HOLD') NOT NULL DEFAULT 'ONGOING',
    `is_termin_by_progress` BOOLEAN NOT NULL DEFAULT false,
    `progress` DECIMAL(5, 2) NOT NULL DEFAULT 0,
    `created_by_id` VARCHAR(36) NULL,
    `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updated_at` DATETIME(6) NOT NULL,

    INDEX `cost_projects_company_id_status_idx`(`company_id`, `status`),
    INDEX `cost_projects_created_by_id_idx`(`created_by_id`),
    UNIQUE INDEX `cost_projects_company_id_name_key`(`company_id`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cost_project_members` (
    `id` VARCHAR(36) NOT NULL,
    `project_id` VARCHAR(36) NOT NULL,
    `user_id` VARCHAR(36) NOT NULL,
    `assigned_by_id` VARCHAR(36) NULL,
    `assigned_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    INDEX `cost_project_members_user_id_idx`(`user_id`),
    INDEX `cost_project_members_assigned_by_id_idx`(`assigned_by_id`),
    UNIQUE INDEX `cost_project_members_project_id_user_id_key`(`project_id`, `user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cost_project_categories` (
    `id` VARCHAR(36) NOT NULL,
    `project_id` VARCHAR(36) NOT NULL,
    `category_id` VARCHAR(36) NOT NULL,
    `selected_by_id` VARCHAR(36) NULL,
    `selected_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    INDEX `cost_project_categories_category_id_idx`(`category_id`),
    INDEX `cost_project_categories_selected_by_id_idx`(`selected_by_id`),
    UNIQUE INDEX `cost_project_categories_project_id_category_id_key`(`project_id`, `category_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `cost_projects` ADD CONSTRAINT `cost_projects_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `company`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_projects` ADD CONSTRAINT `cost_projects_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_project_members` ADD CONSTRAINT `cost_project_members_project_id_fkey` FOREIGN KEY (`project_id`) REFERENCES `cost_projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_project_members` ADD CONSTRAINT `cost_project_members_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_project_members` ADD CONSTRAINT `cost_project_members_assigned_by_id_fkey` FOREIGN KEY (`assigned_by_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_project_categories` ADD CONSTRAINT `cost_project_categories_project_id_fkey` FOREIGN KEY (`project_id`) REFERENCES `cost_projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_project_categories` ADD CONSTRAINT `cost_project_categories_category_id_fkey` FOREIGN KEY (`category_id`) REFERENCES `cost_categories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_project_categories` ADD CONSTRAINT `cost_project_categories_selected_by_id_fkey` FOREIGN KEY (`selected_by_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
