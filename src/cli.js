/* Commands for the person who runs the server:
   migrate | create-super-admin | recover-super-admin <username> | backup | disaster-restore <file> | check-audit */
import { readdir, readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import pg from 'pg';
import { cfg } from './config.js';
const [, , cmd, arg] = process.argv, dir = new URL('../migrations/', import.meta.url);
const owner = async () => { const c = new pg.Client({ connectionString: cfg.ownerDb }); await c.connect(); return c; };
async function migrate() {
  const c = await owner(); try {
    await c.query("SELECT pg_advisory_lock(hashtextextended('migrate',0))"); await c.query('CREATE TABLE IF NOT EXISTS schema_migrations (id text PRIMARY KEY, at timestamptz NOT NULL DEFAULT now())');
    const done = new Set((await c.query('SELECT id FROM schema_migrations')).rows.map(x => x.id)), files = (await readdir(dir)).filter(f => /^\d+_.*\.sql$/.test(f) && f !== '900_grants.sql').sort();
    if (done.size && files.some(f => !done.has(f.slice(0, 3)))) console.log('Reminder: take a backup before updating (npm run backup).');
    for (const f of files) { const id = f.slice(0, 3); if (done.has(id)) continue; await c.query('BEGIN'); try { await c.query(await readFile(new URL(f, dir), 'utf8')); await c.query('INSERT INTO schema_migrations (id) VALUES ($1)', [id]); await c.query('COMMIT'); console.log('applied', f); } catch (e) { await c.query('ROLLBACK'); throw e; } }
    const app = decodeURIComponent(new URL(cfg.db).username); if (!/^[a-z_][a-z0-9_]{0,40}$/i.test(app)) throw new Error('Unusual database user name'); if (app === decodeURIComponent(new URL(cfg.ownerDb).username)) throw new Error('DATABASE_URL and DATABASE_OWNER_URL must use two different database users.');
    await c.query((await readFile(new URL('900_grants.sql', dir), 'utf8')).replaceAll(':"app"', `"${app}"`)); console.log('database is ready');
  } finally { await c.end(); }
}
async function linkFor(id, why) { const { issueCode } = await import('./auth.js'), { pool } = await import('./db.js'), { audit } = await import('./audit.js'); const x = await issueCode(pool, 'activate', id, { minutes: 60, data: { reset: true } }); await audit(null, { id: 'server', name: 'Server console', role: 'system', ip: '' }, why, id); console.log('\nOpen this link within 60 minutes to choose a password and set up the authenticator app:\n\n  ' + cfg.baseUrl + '/activate#' + x.code + '\n'); }
if (cmd === 'migrate') await migrate();
else if (cmd === 'create-super-admin') {
  const { one, tx } = await import('./db.js'), { V } = await import('./util.js'), ask = process.env.ADMIN_JSON ? null : createInterface({ input: process.stdin, output: process.stdout }), a = ask ? { name: await ask.question('Full name: '), username: await ask.question('Username: '), mobile: await ask.question('Mobile: '), email: await ask.question('Official email (optional): ') } : JSON.parse(process.env.ADMIN_JSON); ask?.close();
  const d = [V.text(a, 'name', 80), V.username(a), V.mobile(a, 'mobile'), V.email(a, 'email', false)]; if (await one('SELECT 1 FROM staff_users WHERE lower(username)=$1', [d[1]])) throw new Error('This username exists.');
  const u = await tx(async c => { const n = (await one("INSERT INTO reference_counters (name,n) VALUES ('staff',1) ON CONFLICT (name) DO UPDATE SET n=reference_counters.n+1 RETURNING n", [], c)).n; return one("INSERT INTO staff_users (staff_code, full_name, username, mobile, email, role_id, designation) VALUES ($1,$2,$3,$4,$5,'super_admin','Super Administrator') RETURNING id", ['PZV-S-' + String(n).padStart(4, '0'), ...d], c); }); await linkFor(u.id, 'Super Administrator created');
}
else if (cmd === 'recover-super-admin') { // needs access to the server itself
  const { one, q } = await import('./db.js'); const u = await one("UPDATE staff_users SET mfa_enabled=false, totp_secret=NULL, totp_last_step=0, status='active' WHERE lower(username)=lower($1) AND role_id='super_admin' RETURNING id", [arg || '']); if (!u) throw new Error('No Super Administrator has this username.'); await q('DELETE FROM sessions WHERE user_id=$1', [u.id]); await q('DELETE FROM staff_recovery_codes WHERE staff_id=$1', [u.id]); await linkFor(u.id, 'Super Administrator recovery');
}
else if (cmd === 'backup') { const { createBackup } = await import('./backup.js'); await createBackup(arg === 'manual' ? 'manual' : 'pre_update', { id: 'server', name: 'Server console', role: 'system', ip: '' }); console.log('Backup created and verified.'); }
else if (cmd === 'disaster-restore') { const { disasterRestore } = await import('./backup.js'); const n = await disasterRestore(arg); console.log(`Restored ${n.fileName} from ${n.at}.`); await migrate(); }
else if (cmd === 'check-audit') { const { verifyAudit } = await import('./audit.js'); console.log(await verifyAudit()); }
else console.log('Commands: migrate, create-super-admin, recover-super-admin <username>, backup, disaster-restore <file>, check-audit');
process.exit(0);
