-- Tanpa fase Won Deals aktif, fase akhir pipeline Deal menjadi fase Won. Deal lama yang sudah berada di fase
-- akhir company tersebut (belum Won dan bukan Lost) dijadikan Won, lalu unitnya SOLD dan reservasinya Selesai,
-- sama seperti Deal yang baru masuk ke fase Won. Aman dijalankan ulang.

-- 1. Deal di fase akhir menjadi Won (status penutup company).
UPDATE `lead` l
JOIN `stage` st
  ON st.`id` = l.`stage_id`
  AND st.`entity_type` = 'deal'
  AND st.`is_terminal` = TRUE
JOIN `status` won_status
  ON won_status.`company_id` = l.`company_id`
  AND won_status.`type` = 'deal'
  AND won_status.`is_closing_status` = TRUE
LEFT JOIN `status` s ON s.`id` = l.`status_id`
LEFT JOIN `stage` won
  ON won.`company_id` = l.`company_id`
  AND won.`entity_type` = 'deal'
  AND won.`is_won` = TRUE
  AND won.`is_active` = TRUE
SET
  l.`status_id` = won_status.`id`,
  l.`deal_closing_date` = COALESCE(l.`deal_closing_date`, CURRENT_DATE())
WHERE l.`is_deal` = TRUE
  AND won.`id` IS NULL
  AND COALESCE(s.`is_closing_status`, FALSE) = FALSE
  AND COALESCE(s.`is_failed_status`, FALSE) = FALSE;

-- 2. Reservasi Deal Won yang masih Aktif menjadi Selesai.
UPDATE `reservations` r
JOIN `lead` l
  ON l.`id` = r.`lead_id`
  AND l.`deal_unit_id` = r.`unit_id`
  AND l.`is_deal` = TRUE
  AND l.`deal_unit_claimed` = TRUE
JOIN `status` s
  ON s.`id` = l.`status_id`
  AND s.`is_closing_status` = TRUE
SET r.`status` = 'COMPLETED', r.`expires_at` = NULL
WHERE r.`status` = 'ACTIVE';

-- 3. Unit Deal Won yang masih RESERVED menjadi SOLD.
UPDATE `product_units` u
JOIN `lead` l
  ON l.`deal_unit_id` = u.`id`
  AND l.`company_id` = u.`company_id`
  AND l.`is_deal` = TRUE
  AND l.`deal_unit_claimed` = TRUE
JOIN `status` s
  ON s.`id` = l.`status_id`
  AND s.`is_closing_status` = TRUE
SET u.`status` = 'SOLD'
WHERE u.`status` = 'RESERVED';
