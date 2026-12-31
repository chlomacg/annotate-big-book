import { execFileSync } from 'node:child_process';
import { Client } from 'pg';

// Wipes the test database and builds it from the Drizzle schema.
export default async function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url || !new URL(url).pathname.includes('test')) {
    throw new Error('Set TEST_DATABASE_URL to a throwaway database with "test" in its name. It gets wiped.');
  }
  const client = new Client({ connectionString: url });
  await client.connect();
  await client.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await client.end();
  execFileSync('npx', ['drizzle-kit', 'push', '--force'], {
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'inherit',
  });
}
