// Applies schema.sql to the database in DATABASE_URL.
// Usage:  node --env-file=.env scripts/migrate.mjs [--dry]
// Every statement is idempotent (IF NOT EXISTS), so re-running is safe.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dry = process.argv.includes('--dry');
const file = join(dirname(fileURLToPath(import.meta.url)), '..', 'schema.sql');

// Strip comments, then split on semicolons. Fine for this file: no functions
// or dollar-quoted blocks, which would need a smarter parser.
const statements = readFileSync(file, 'utf8')
  .replace(/--[^\n]*/g, '')
  .split(';')
  .map((s) => s.trim())
  .filter(Boolean);

console.log(`${statements.length} statement(s) in schema.sql`);

if (dry) {
  statements.forEach((s, i) => console.log(`\n[${i + 1}] ${s.replace(/\s+/g, ' ')}`));
  process.exit(0);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set. Run `vercel env pull .env` first, or pass --env-file.');
  process.exit(1);
}

// Imported here, not at the top, so --dry works before `npm install`.
const { neon } = await import('@neondatabase/serverless');
const sql = neon(url);
for (const [i, statement] of statements.entries()) {
  const label = statement.replace(/\s+/g, ' ').slice(0, 70);
  try {
    await sql.query(statement);
    console.log(`  ok   [${i + 1}/${statements.length}] ${label}`);
  } catch (err) {
    console.error(`  FAIL [${i + 1}/${statements.length}] ${label}\n       ${err.message}`);
    process.exit(1);
  }
}
console.log('\nSchema applied.');
