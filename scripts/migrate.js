// Applies any files in supabase/migrations that this database has not had yet.
// Uses the same history table as the Supabase CLI, so the two never repeat each other's work.
import { readdir, readFile } from 'node:fs/promises';
import { db, tx } from '../server/db.js';

const dir = new URL('../supabase/migrations/', import.meta.url);
await db.query('create schema if not exists supabase_migrations');
await db.query('create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text)');
const done = new Set((await db.query('select version, name from supabase_migrations.schema_migrations')).rows.flatMap((r) => [r.version, r.name]));
let n = 0;
for (const f of (await readdir(dir)).filter((x) => x.endsWith('.sql')).sort()) {
  const [, version, name] = /^(\d+)_(.+)\.sql$/.exec(f);
  if (done.has(version) || done.has(name)) continue;
  const sql = await readFile(new URL(f, dir), 'utf8');
  await tx(async (c) => { await c.query(sql); await c.query('insert into supabase_migrations.schema_migrations (version, statements, name) values ($1,$2,$3)', [version, [sql], name]); });
  console.log('applied', f);
  n++;
}
console.log(n ? `${n} migration${n > 1 ? 's' : ''} applied.` : 'The database is up to date.');
await db.end();
