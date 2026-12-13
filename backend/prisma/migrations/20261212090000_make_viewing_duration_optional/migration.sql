-- Durasi visit dibuat opsional; data lama tetap dipertahankan.
ALTER TABLE `viewing` MODIFY `duration_minutes` INTEGER NULL;
