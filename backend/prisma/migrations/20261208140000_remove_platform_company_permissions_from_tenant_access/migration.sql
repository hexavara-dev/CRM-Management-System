-- Company administration is a platform-level Super Admin capability.
-- It must not appear as an employee permission in tenant Access Control.
DELETE FROM `permission`
WHERE `code` IN ('companies.view', 'companies.manage');
