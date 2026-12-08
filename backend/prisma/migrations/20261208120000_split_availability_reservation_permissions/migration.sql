INSERT INTO `permission` (`id`, `code`, `name`, `module`, `feature`, `description`)
VALUES (
    '00000000-0000-4000-8000-000000001043',
    'availability.view',
    'Lihat Availability',
    'Availability & Reservation',
    'Availability',
    'Melihat ketersediaan project, hierarchy, unit, dan harga jual.'
)
ON DUPLICATE KEY UPDATE
    `name` = VALUES(`name`),
    `module` = VALUES(`module`),
    `feature` = VALUES(`feature`),
    `description` = VALUES(`description`);

UPDATE `permission`
SET
    `module` = 'Availability & Reservation',
    `feature` = 'Reservations',
    `description` = CASE `code`
        WHEN 'reservations.view' THEN 'Melihat daftar dan detail reservasi.'
        WHEN 'reservations.create' THEN 'Membuat reservasi unit.'
        WHEN 'reservations.manage' THEN 'Mengubah data, status, dan mengelola reservasi.'
        ELSE `description`
    END
WHERE `code` IN ('reservations.view', 'reservations.create', 'reservations.manage');

INSERT IGNORE INTO `role_permission` (`company_id`, `role_id`, `permission_id`)
SELECT c.`id`, r.`id`, p.`id`
FROM `company` c
CROSS JOIN `role` r
CROSS JOIN `permission` p
WHERE p.`code` = 'availability.view'
  AND r.`code` IN ('super_admin', 'owner', 'member');
