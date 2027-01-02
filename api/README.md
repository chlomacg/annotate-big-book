Requires docker.

To set up a local dev environment:
`npm i`
`npm run setup`

Then you can `npm run dev` here or at the project root (change the postgres credentials in .env first if you like)

Should you modify the schema via `src/db/schema.ts` and/or modify the debug data via `scripts/populateDebugData.ts`, restart the database with:
`npm run rebuild-debug-db`

## Upgrading an existing database
Run this before starting the new API code (back up first):
`psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f sql/001_onboarding.sql`
`psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f sql/002_replies.sql`
`psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f sql/003_follows.sql`
`psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f sql/004_privacy_bookmarks_quotes.sql`
`psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f sql/005_follow_requests.sql`
`psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f sql/006_edit_delete_posts.sql`

## Tests
Needs a throwaway Postgres 18 database with "test" in its name. **It is wiped on every run.**
`docker exec pg18 createdb -U <your POSTGRES_USER> app_test` (once), then
`TEST_DATABASE_URL=postgresql://<user>:<password>@localhost:5432/app_test npm test`
