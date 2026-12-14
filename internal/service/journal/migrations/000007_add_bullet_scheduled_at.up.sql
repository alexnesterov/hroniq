ALTER TABLE bullets
ADD COLUMN scheduled_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
UPDATE bullets
SET scheduled_at = created_at;
DROP INDEX IF EXISTS idx_bullets_user_scheduled_date;
CREATE INDEX idx_bullets_user_scheduled_date_at ON bullets (user_id, scheduled_date, scheduled_at)
WHERE deleted_at IS NULL;