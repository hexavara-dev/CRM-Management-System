-- Make existing system visit statuses match the survey workflow labels.
UPDATE `status` SET `name` = 'Terjadwal'
WHERE `type` = 'viewing' AND `is_system_status` = 1 AND `name` = 'direncanakan';

UPDATE `status` SET `name` = 'Reschedule'
WHERE `type` = 'viewing' AND `is_system_status` = 1 AND `name` = 'perlu reschedule';

UPDATE `status` SET `name` = 'Selesai'
WHERE `type` = 'viewing' AND `is_system_status` = 1 AND `name` = 'sudah visit';

UPDATE `status` SET `name` = 'Dibatalkan'
WHERE `type` = 'viewing' AND `is_system_status` = 1 AND `name` = 'gagal';
