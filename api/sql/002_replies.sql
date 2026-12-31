-- Replies become ordinary posts that point at their parent. Safe to run more than once.
-- Run together with deploying the new API code (the old code still reads post.replies):
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f api/sql/002_replies.sql
BEGIN;

ALTER TABLE "post" ADD COLUMN IF NOT EXISTS "parent_id" uuid;
ALTER TABLE "post" DROP CONSTRAINT IF EXISTS "post_parent_id_fkey";
ALTER TABLE "post" ADD CONSTRAINT "post_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "post" ("id");
CREATE INDEX IF NOT EXISTS "post_parent_id_idx" ON "post" USING btree ("parent_id");

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = current_schema() AND table_name = 'post' AND column_name = 'replies') THEN
    UPDATE "post" AS child SET "parent_id" = parent."id" FROM "post" AS parent WHERE child."id" = ANY(parent."replies");
    ALTER TABLE "post" DROP COLUMN "replies";
  END IF;
END $$;

COMMIT;
