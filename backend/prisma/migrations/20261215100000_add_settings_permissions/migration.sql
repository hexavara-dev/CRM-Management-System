-- Permission menu Settings: Role Management dan Access Control kini dikontrol lewat permission (tetap khusus Admin Perusahaan).
-- Idempoten: ID tetap dan INSERT ... ON DUPLICATE KEY UPDATE / INSERT IGNORE.

INSERT INTO `permission` (`id`, `code`, `name`, `module`, `feature`, `description`, `updated_at`)
VALUES
    ('00000000-0000-4000-8000-000000001090', 'roles.view', 'Lihat Role', 'Settings', 'Role Management', 'Melihat daftar role dan permission-nya.', CURRENT_TIMESTAMP(6)),
    ('00000000-0000-4000-8000-000000001091', 'roles.manage', 'Kelola Role', 'Settings', 'Role Management', 'Membuat, mengubah, dan menghapus role.', CURRENT_TIMESTAMP(6)),
    ('00000000-0000-4000-8000-000000001092', 'access-control.view', 'Lihat Access Control', 'Settings', 'Access Control', 'Melihat akses efektif tiap user.', CURRENT_TIMESTAMP(6)),
    ('00000000-0000-4000-8000-000000001093', 'access-control.manage', 'Kelola Access Control', 'Settings', 'Access Control', 'Mengubah akses khusus tiap user.', CURRENT_TIMESTAMP(6))
ON DUPLICATE KEY UPDATE
    `name` = VALUES(`name`),
    `module` = VALUES(`module`),
    `feature` = VALUES(`feature`),
    `description` = VALUES(`description`);

-- Selama ini kedua menu hanya untuk Admin Perusahaan (dan super admin), jadi akses awalnya tidak berubah.
INSERT IGNORE INTO `role_permission` (`company_id`, `role_id`, `permission_id`)
SELECT c.`id`, r.`id`, p.`id`
FROM `company` c
CROSS JOIN `role` r
CROSS JOIN `permission` p
WHERE p.`code` IN ('roles.view', 'roles.manage', 'access-control.view', 'access-control.manage')
  AND r.`code` IN ('super_admin', 'owner');
