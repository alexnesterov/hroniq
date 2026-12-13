ALTER TABLE bullets
ADD COLUMN scheduled_date DATE;
UPDATE bullets
SET scheduled_date = (created_at AT TIME ZONE 'UTC')::date
WHERE scheduled_date IS NULL;
CREATE INDEX idx_bullets_user_scheduled_date ON bullets (user_id, scheduled_date)
WHERE deleted_at IS NULL;