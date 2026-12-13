-- activity_type Deal kini dapat berisi ID LeadActivityType (36 karakter); data lama tetap utuh.
ALTER TABLE `deal_activity` MODIFY `activity_type` VARCHAR(50) NOT NULL;
