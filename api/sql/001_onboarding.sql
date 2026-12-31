-- Adds the public handle and onboarding flag. Safe to run more than once.
-- Run before starting the new API code:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f api/sql/001_onboarding.sql
BEGIN;

ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "username" varchar(24);
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "onboarded" boolean DEFAULT false NOT NULL;

ALTER TABLE "user" DROP CONSTRAINT IF EXISTS "user_username_unique";
ALTER TABLE "user" ADD CONSTRAINT "user_username_unique" UNIQUE ("username");

ALTER TABLE "user" DROP CONSTRAINT IF EXISTS "user_username_format";
ALTER TABLE "user" ADD CONSTRAINT "user_username_format" CHECK ("username" ~ '^[a-z0-9_]{3,24}$');

ALTER TABLE "user" DROP CONSTRAINT IF EXISTS "user_onboarded_profile";
ALTER TABLE "user" ADD CONSTRAINT "user_onboarded_profile"
  CHECK (NOT "onboarded" OR ("username" IS NOT NULL AND char_length(btrim("name")) BETWEEN 1 AND 40));

-- Google profile photos are no longer stored.
UPDATE "user" SET "image" = NULL WHERE "image" IS NOT NULL;

COMMIT;
