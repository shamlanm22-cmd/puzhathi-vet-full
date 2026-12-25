import pg from 'pg';
import { cfg } from './config.js';
pg.types.setTypeParser(1082, v => v);            // dates stay as YYYY-MM-DD text
pg.types.setTypeParser(1083, v => v.slice(0, 5)); // times as HH:MM
pg.types.setTypeParser(20, Number);
export const pool = new pg.Pool({ connectionString: cfg.db, max: 15, application_name: 'puzhathi-web', statement_timeout: 15000 });
pool.on('error', e => console.error('database connection:', e.message));
export const q = (text, args) => pool.query(text, args);
export const rows = async (text, args, c = pool) => (await c.query(text, args)).rows;
export const one = async (text, args, c = pool) => (await c.query(text, args)).rows[0] || null;
export async function tx(fn) {
  const c = await pool.connect();
  try { await c.query('BEGIN'); const r = await fn(c); await c.query('COMMIT'); return r; }
  catch (e) { await c.query('ROLLBACK').catch(() => { }); throw e; }
  finally { c.release(); }
}
export const lock = (c, name) => c.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [name]);
/* Settings are read often, so they are kept for a few seconds */
const cache = new Map();
export async function setting(table, key, c) {
  if (!['hospital_settings', 'system_configurations'].includes(table)) throw new Error('bad table');
  const k = table + key, hit = cache.get(k); if (!c && hit && hit.t > Date.now()) return hit.v;
  const v = (await one(`SELECT value FROM ${table} WHERE key = $1`, [key], c))?.value; cache.set(k, { v, t: Date.now() + 3000 }); return v;
}
export const forgetSettings = () => cache.clear();
