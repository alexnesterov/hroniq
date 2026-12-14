DROP INDEX IF EXISTS idx_bullets_user_scheduled_date_at;
CREATE INDEX IF NOT EXISTS idx_bullets_user_scheduled_date ON bullets (user_id, scheduled_date)
WHERE deleted_at IS NULL;
ALTER TABLE bullets DROP COLUMN IF EXISTS scheduled_at;