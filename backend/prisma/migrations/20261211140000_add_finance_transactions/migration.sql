-- Finance tahap 3a: transaksi kas & bank beserta lampirannya. Hanya menambah tabel.
-- CreateTable
CREATE TABLE `finance_transactions` (
    `id` VARCHAR(36) NOT NULL,
    `company_id` VARCHAR(36) NOT NULL,
    `number` VARCHAR(30) NOT NULL,
    `type` ENUM('INCOME', 'EXPENSE', 'TRANSFER') NOT NULL,
    `status` ENUM('PENDING', 'CONFIRMED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `source` ENUM('MANUAL', 'COST_IN', 'COST_OUT') NOT NULL DEFAULT 'MANUAL',
    `source_id` VARCHAR(36) NULL,
    `transaction_date` DATE NOT NULL,
    `amount` DECIMAL(18, 2) NOT NULL,
    `description` VARCHAR(255) NULL,
    `account_id` VARCHAR(36) NOT NULL,
    `target_account_id` VARCHAR(36) NULL,
    `category_id` VARCHAR(36) NULL,
    `project_id` VARCHAR(36) NULL,
    `rejection_reason` VARCHAR(1000) NULL,
    `created_by_id` VARCHAR(36) NULL,
    `confirmed_by_id` VARCHAR(36) NULL,
    `confirmed_at` DATETIME(6) NULL,
    `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updated_at` DATETIME(6) NOT NULL,
    INDEX `finance_transactions_company_id_transaction_date_idx`(`company_id`, `transaction_date`),
    INDEX `finance_transactions_company_id_status_idx`(`company_id`, `status`),
    INDEX `finance_transactions_account_id_idx`(`account_id`),
    INDEX `finance_transactions_target_account_id_idx`(`target_account_id`),
    INDEX `finance_transactions_category_id_idx`(`category_id`),
    INDEX `finance_transactions_project_id_idx`(`project_id`),
    INDEX `finance_transactions_company_id_source_source_id_idx`(`company_id`, `source`, `source_id`),
    INDEX `finance_transactions_created_by_id_idx`(`created_by_id`),
    INDEX `finance_transactions_confirmed_by_id_idx`(`confirmed_by_id`),
    UNIQUE INDEX `finance_transactions_company_id_number_key`(`company_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
-- CreateTable
CREATE TABLE `finance_transaction_attachments` (
    `id` VARCHAR(36) NOT NULL,
    `transaction_id` VARCHAR(36) NOT NULL,
    `file_name` VARCHAR(255) NOT NULL,
    `file_url` VARCHAR(1024) NOT NULL,
    `file_type` VARCHAR(100) NOT NULL,
    `file_size` INTEGER NOT NULL,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    INDEX `finance_transaction_attachments_transaction_id_idx`(`transaction_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `finance_transactions` ADD CONSTRAINT `finance_transactions_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `company`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `finance_transactions` ADD CONSTRAINT `finance_transactions_account_id_fkey` FOREIGN KEY (`account_id`) REFERENCES `finance_accounts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `finance_transactions` ADD CONSTRAINT `finance_transactions_target_account_id_fkey` FOREIGN KEY (`target_account_id`) REFERENCES `finance_accounts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `finance_transactions` ADD CONSTRAINT `finance_transactions_category_id_fkey` FOREIGN KEY (`category_id`) REFERENCES `finance_expense_categories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `finance_transactions` ADD CONSTRAINT `finance_transactions_project_id_fkey` FOREIGN KEY (`project_id`) REFERENCES `cost_projects`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `finance_transactions` ADD CONSTRAINT `finance_transactions_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `finance_transactions` ADD CONSTRAINT `finance_transactions_confirmed_by_id_fkey` FOREIGN KEY (`confirmed_by_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `finance_transaction_attachments` ADD CONSTRAINT `finance_transaction_attachments_transaction_id_fkey` FOREIGN KEY (`transaction_id`) REFERENCES `finance_transactions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
