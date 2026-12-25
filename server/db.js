import pg from 'pg';
import { config } from './config.js';

pg.types.setTypeParser(20, Number); // bigint: totals stay far below 2^53

export const db = new pg.Pool({
  connectionString: config.databaseUrl.replace(/[?&]sslmode=[^&]+/, ''),
  // With the certificate from Supabase's database settings, the connection is also checked against it.
  ssl: config.databaseSsl ? (config.databaseCa ? { ca: config.databaseCa } : { rejectUnauthorized: false }) : false,
  max: 10,
  idleTimeoutMillis: 60000,
  keepAlive: true,
  connectionTimeoutMillis: 10000,
});
db.on('error', (e) => console.error('database connection lost:', e.message));

// Opening a connection takes several trips to the database, so a few always stay open and ready.
const READY = 5, warm = () => Promise.all(Array.from({ length: READY }, () => db.query('select 1'))).catch(() => {});
export function stayReady() { setInterval(() => { warm(); gameConfig(true).catch(() => {}); }, 20000).unref(); return warm(); }

export const one = async (sql, params) => (await db.query(sql, params)).rows[0] ?? null;
export const many = async (sql, params) => (await db.query(sql, params)).rows;

export async function tx(work) {
  const c = await db.connect();
  try {
    await c.query('begin');
    const out = await work(c);
    await c.query('commit');
    return out;
  } catch (e) {
    await c.query('rollback').catch(() => {});
    throw e;
  } finally { c.release(); }
}

let cached = null, readAt = 0;
export async function gameConfig(fresh = false) {
  if (fresh || !cached || Date.now() - readAt > 30000) {
    cached = Object.fromEntries((await many('select key, value from private.game_config')).map((r) => [r.key, r.value]));
    readAt = Date.now();
  }
  return cached;
}
