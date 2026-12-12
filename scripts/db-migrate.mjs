import { readFile } from 'node:fs/promises';
import { neon } from '@neondatabase/serverless';

const connectionString = process.env.NEON_DATABASE_URL?.trim();
if (!connectionString) {
  throw new Error('Set NEON_DATABASE_URL in the environment before running migrations.');
}

const migrationUrl = new URL('../migrations/0001_init.sql', import.meta.url);
const migration = await readFile(migrationUrl, 'utf8');
const statements = migration
  .split(';')
  .map((statement) => statement.trim())
  .filter(Boolean);
const sql = neon(connectionString);

for (const statement of statements) {
  await sql.query(statement);
}

console.info(`Applied ${statements.length} idempotent migration statements.`);
