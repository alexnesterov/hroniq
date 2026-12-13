DROP INDEX IF EXISTS idx_bullets_user_scheduled_date;
ALTER TABLE bullets DROP COLUMN IF EXISTS scheduled_date;