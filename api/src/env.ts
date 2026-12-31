// Imported first by index.ts, so a missing setting is reported by name instead of failing somewhere later.
const missing = (names: string[]) => names.filter((name) => !process.env[name]);

const required = missing(['DATABASE_URL', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET']);
if (required.length) {
  console.error(`Cannot start the API. Missing in api/.env: ${required.join(', ')}. See api/example.env.`);
  process.exit(1);
}

const recommended = missing(['BETTER_AUTH_URL', 'BETTER_AUTH_SECRET']);
if (recommended.length) {
  console.warn(`Warning: ${recommended.join(', ')} not set in api/.env. Set these before going live.`);
}
