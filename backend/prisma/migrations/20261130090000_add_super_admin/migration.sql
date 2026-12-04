-- Super admin: mengelola company dan user lintas tenant (role super_admin).
-- Kolom company_id wajib diisi, jadi super admin ditempatkan di company platform internal
-- yang tidak muncul di daftar company yang dikelola.
-- Password default WAJIB diganti setelah login pertama (halaman Profil).
-- Idempoten: tidak membuat ulang jika email super admin sudah ada.

INSERT INTO `company` (`id`, `name`, `plan`, `created_at`)
SELECT '00000000-0000-4000-8000-000000000001', 'Hexavara Platform', 'internal', CURRENT_TIMESTAMP(6)
WHERE NOT EXISTS (SELECT 1 FROM `user` WHERE `email` = 'superadmin@hexavara.com')
  AND NOT EXISTS (SELECT 1 FROM `company` WHERE `id` = '00000000-0000-4000-8000-000000000001');

INSERT INTO `user` (`id`, `company_id`, `email`, `name`, `role`, `password`, `created_at`)
SELECT '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'superadmin@hexavara.com',
  'Super Admin', 'super_admin', '$2b$10$T2a6dsxL8V6Ci5YZJDAg/ORRItOn5YIFu8JMFnY.j6eUu7tYODNKO', CURRENT_TIMESTAMP(6)
WHERE NOT EXISTS (SELECT 1 FROM `user` WHERE `email` = 'superadmin@hexavara.com');
