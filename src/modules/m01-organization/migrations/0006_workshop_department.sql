-- A command workshop may sit under one of its command's departments (e.g. the CLD department of NNC).
-- The service checks that the department belongs to the workshop's command.
ALTER TABLE org_workshop ADD COLUMN department_id TEXT;
CREATE INDEX org_workshop_department_ix ON org_workshop(department_id);
