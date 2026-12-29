-- Perbaiki unit Deal Won yang masih RESERVED. Saat sebuah fase baru dijadikan fase Won, Deal yang sudah
-- berada di fase itu ikut menjadi Won dan reservasinya Selesai, tetapi unitnya tidak ikut menjadi SOLD
-- (keadaan sebelum dibaca setelah tanda Won fase terpasang). Kodenya sudah diperbaiki; migrasi ini
-- menyamakan data lama: unit yang dipegang Deal berstatus Won (status penutup) dijadikan SOLD.
-- Aman dijalankan ulang; unit selain RESERVED tidak disentuh.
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
