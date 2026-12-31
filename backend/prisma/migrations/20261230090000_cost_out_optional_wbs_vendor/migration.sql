-- Pengeluaran proyek boleh tanpa pekerjaan WBS dan tanpa vendor.
ALTER TABLE `cost_outs` MODIFY `wbs_item_id` VARCHAR(36) NULL;
ALTER TABLE `cost_outs` MODIFY `vendor_id` VARCHAR(36) NULL;
