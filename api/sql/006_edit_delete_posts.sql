-- Editing and deleting posts.
ALTER TABLE post ADD COLUMN IF NOT EXISTS edited_at timestamptz;
ALTER TABLE post ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
