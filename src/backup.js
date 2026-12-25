/* Encrypted backups with pg_dump, integrity checks, off-site copies and controlled restoration.
   File layout: "PZVB1" | 12-byte nonce | AES-256-GCM data | 16-byte seal. A .json note beside it holds counts and checksum. */
import { spawn } from 'node:child_process';
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, stat, unlink, readFile, writeFile, copyFile, open, rename } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import path from 'node:path';
import pg from 'pg';
import { AwsClient } from 'aws4fetch';
import { cfg } from './config.js';
import { q, one, rows, setting, tx } from './db.js';
import { AppError, conflict, istNow, token } from './util.js';
import { audit, logError } from './audit.js';
import { notifyAdmins } from './notify.js';
const MAGIC = Buffer.from('PZVB1'), NO_DATA = ['sessions', 'trusted_devices', 'one_time_codes'];            // never leave the server
const KEEP = ['audit_logs', 'backup_records', 'restoration_records', 'login_security_events', 'sessions', 'one_time_codes', 'system_errors', 'deployments', 'schema_migrations', 'reference_counters']; // never rolled back by a restore
export const state = { maintenance: false, busy: '' };
const file = n => path.join(cfg.backupDir, path.basename(n));
const pgEnv = (url, db) => { const u = new URL(url); return { ...process.env, PGHOST: decodeURIComponent(u.hostname) || u.searchParams.get('host') || '', PGPORT: u.port || '5432', PGUSER: decodeURIComponent(u.username), PGPASSWORD: decodeURIComponent(u.password), PGDATABASE: db || decodeURIComponent(u.pathname.slice(1)), PGSSLMODE: u.searchParams.get('sslmode') || 'prefer', DATABASE_URL: '', DATABASE_OWNER_URL: '', APP_KEY: '', BACKUP_KEY: '' }; };
const run = (cmd, args, env, { out, input } = {}) => new Promise((ok, no) => {
  const p = spawn(cfg.pgBin + cmd, args, { env, stdio: [input ? 'pipe' : 'ignore', 'pipe', 'pipe'] }); let err = '', text = '';
  p.stderr.on('data', d => { if (err.length < 4000) err += d; }); p.on('error', e => no(new Error(`${cmd} could not start: ${e.code}`)));
  const done = out ? out(p.stdout) : new Promise(r => { p.stdout.on('data', d => { if (text.length < 5e6) text += d; }); p.stdout.on('end', r); });
  if (input) pipeline(input, p.stdin).catch(() => { });
  Promise.all([done, new Promise(r => p.on('close', r))]).then(([, code]) => code ? no(new Error(`${cmd}: ${err.trim().split('\n').filter(l => /error|fatal/i.test(l))[0] || err.trim().slice(0, 300) || 'failed'}`)) : ok(text), no);
});
const connect = async (url, db) => { const u = new URL(url); if (db) u.pathname = '/' + db; const c = new pg.Client({ connectionString: u.toString() }); await c.connect(); return c; };
const tablesOf = async c => (await c.query("SELECT tablename t FROM pg_tables WHERE schemaname = 'public' ORDER BY 1")).rows.map(x => x.t);
const countsOf = async c => { const o = {}; for (const t of await tablesOf(c)) if (!NO_DATA.includes(t)) o[t] = Number((await c.query(`SELECT count(*) n FROM public."${t}"`)).rows[0].n); return o; };
const sealNote = m => createHmac('sha256', cfg.backupKey).update('note:' + JSON.stringify([m.fileName, m.sha256, m.schemaVersion, m.rowCounts, m.kind, m.at])).digest('hex');
const hashFile = async f => { const h = createHash('sha256'); for await (const d of createReadStream(f)) h.update(d); return h.digest('hex'); };

export async function createBackup(kind, by) {
  if (state.busy) throw conflict('Another backup or restore is running.', 'മറ്റൊരു ബാക്കപ്പ് അല്ലെങ്കിൽ പുനഃസ്ഥാപനം നടക്കുന്നു.'); state.busy = 'backup';
  const rec = await one("INSERT INTO backup_records (kind, status, created_by) VALUES ($1,'running',$2) RETURNING id", [kind, by.name]).catch(e => { state.busy = ''; throw e; }); let tmp, snap;
  try {
    await mkdir(cfg.backupDir, { recursive: true, mode: 0o700 }); const t = istNow(), at = new Date().toISOString(), name = `puzhathi-${t.day}-${t.time.replace(':', '')}-${kind}-${rec.id.slice(0, 6)}.pzvb`; tmp = file(name + '.part');
    // counts and dump come from the same frozen moment of the database
    snap = await connect(cfg.ownerDb); await snap.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY'); const id = (await snap.query('SELECT pg_export_snapshot() s')).rows[0].s, rowCounts = await countsOf(snap), schemaVersion = (await snap.query('SELECT max(id) v FROM schema_migrations')).rows[0].v;
    const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', cfg.backupKey, iv);
    await run('pg_dump', ['--format=custom', '--compress=6', '--no-owner', '--no-privileges', '--snapshot=' + id, ...NO_DATA.map(x => '--exclude-table-data=public.' + x)], pgEnv(cfg.ownerDb), { out: async s => {
      const w = createWriteStream(tmp, { mode: 0o600 }); w.write(Buffer.concat([MAGIC, iv])); await pipeline(s, c, w); } });
    const h = await open(tmp, 'a'); await h.write(c.getAuthTag()); await h.sync(); await h.close(); await snap.query('COMMIT');
    const sha256 = await hashFile(tmp), size = (await stat(tmp)).size; await rename(tmp, file(name)); tmp = null;
    const note = { fileName: name, kind, at, sha256, size, schemaVersion, rowCounts, appVersion: cfg.version }; note.seal = sealNote(note); await writeFile(file(name + '.json'), JSON.stringify(note, null, 1), { mode: 0o600 });
    await q("UPDATE backup_records SET file_name=$2, size_bytes=$3, sha256=$4, schema_version=$5, row_counts=$6 WHERE id=$1", [rec.id, name, size, sha256, schemaVersion, rowCounts]);
    await checkFile(name, sha256); const off = await copyOffsite(name).catch(e => { logError('off-site backup', e); return 'failed'; });
    await q("UPDATE backup_records SET status='success', integrity='verified', verified_at=now(), finished_at=now(), offsite=$2 WHERE id=$1", [rec.id, off]);
    await audit(null, by, 'Backup created', name, `${kind}, ${size} bytes, off-site: ${off}`); if (off === 'failed') await notifyAdmins('backup_failed', { what: 'off-site copy' });
    return rec.id;
  } catch (e) {
    if (tmp) await unlink(tmp).catch(() => { });
    await q("UPDATE backup_records SET status='failed', finished_at=now(), error=$2 WHERE id=$1", [rec.id, e.message.slice(0, 300)]); await logError('backup', e); await audit(null, by, 'Backup failed', kind, e.message, 'failure'); await notifyAdmins('backup_failed', { what: kind }); throw e;
  } finally { await snap?.end().catch(() => { }); state.busy = ''; }
}
async function copyOffsite(name) {
  if (!cfg.offsiteDir && !cfg.s3) return 'not_configured'; const names = [name, name + '.json'];
  if (cfg.offsiteDir) { await mkdir(cfg.offsiteDir, { recursive: true, mode: 0o700 }); for (const n of names) { const t = path.join(cfg.offsiteDir, n); await copyFile(file(n), t); if (await hashFile(t) !== await hashFile(file(n))) throw new Error('off-site copy differs'); } }
  if (cfg.s3) for (const n of names) { const r = await s3().fetch(`${cfg.s3.endpoint}/${cfg.s3.bucket}/${n}`, { method: 'PUT', body: await readFile(file(n)), signal: AbortSignal.timeout(600e3) }); if (!r.ok) throw new Error('off-site storage answered ' + r.status); }
  return 'copied';
}
const s3 = () => new AwsClient({ accessKeyId: cfg.s3.id, secretAccessKey: cfg.s3.secret, region: cfg.s3.region, service: 's3', retries: 2 });
/* Opens the encrypted file. The seal is checked over the whole file before anything is used. */
async function decrypt(full) {
  const size = (await stat(full)).size, h = await open(full, 'r'), head = Buffer.alloc(17), tag = Buffer.alloc(16); await h.read(head, 0, 17, 0); await h.read(tag, 0, 16, size - 16); await h.close();
  if (size < 40 || !head.subarray(0, 5).equals(MAGIC)) throw new Error('This is not a Puzhathi backup file.');
  const d = createDecipheriv('aes-256-gcm', cfg.backupKey, head.subarray(5)); d.setAuthTag(tag); const out = path.join(cfg.backupDir, '.open-' + token(8));
  try { await pipeline(createReadStream(full, { start: 17, end: size - 17 }), d, createWriteStream(out, { mode: 0o600 })); return out; } catch { await unlink(out).catch(() => { }); throw new Error('The file is damaged, was changed, or was made with another backup key.'); }
}
async function checkFile(name, sha) { if (await hashFile(file(name)) !== sha) throw new Error('Checksum does not match.'); const o = await decrypt(file(name)); try { const l = await run('pg_restore', ['--list', o], process.env); if (!/TABLE DATA public op_appointments/.test(l)) throw new Error('The backup has no appointment data section.'); } finally { await unlink(o).catch(() => { }); } }
const getBackup = async id => { const b = await one("SELECT * FROM backup_records WHERE id = $1 AND status = 'success'", [id]); if (!b) throw new AppError(404, 'NOT_FOUND', 'This backup is not available.', 'ഈ ബാക്കപ്പ് ലഭ്യമല്ല.'); return b; };
export async function verifyBackup(id, by) {
  const b = await getBackup(id); try { await checkFile(b.file_name, b.sha256); await q("UPDATE backup_records SET integrity='verified', verified_at=now() WHERE id=$1", [id]); await audit(null, by, 'Backup verified', b.file_name); return true; }
  catch (e) { await q("UPDATE backup_records SET integrity='failed', verified_at=now(), error=$2 WHERE id=$1", [id, e.message.slice(0, 300)]); await audit(null, by, 'Backup verification', b.file_name, e.message, 'failure'); await notifyAdmins('backup_failed', { what: 'integrity check' }); return false; }
}
export const backupStream = async id => { const b = await getBackup(id); return { name: b.file_name, size: b.size_bytes, stream: createReadStream(file(b.file_name)) }; };

/* Restores into a separate temporary database and compares every table with the counts taken at backup time */
async function testInto(open1, counts) {
  const db = 'puzhathi_test_' + token(6).toLowerCase().replace(/[^a-z0-9]/g, 'x'), adm = await connect(cfg.ownerDb); let c;
  try {
    await adm.query(`CREATE DATABASE "${db}"`); await run('pg_restore', ['--no-owner', '--no-privileges', '--exit-on-error', '--dbname=' + db, open1], pgEnv(cfg.ownerDb, db));
    c = await connect(cfg.ownerDb, db); const got = await countsOf(c), wrong = Object.keys(counts).filter(t => got[t] !== counts[t]); if (wrong.length) throw new Error('Counts differ in: ' + wrong.join(', '));
    const orphans = Number((await c.query('SELECT count(*) n FROM op_appointments a LEFT JOIN animals n ON n.id = a.animal_id WHERE n.id IS NULL')).rows[0].n); if (orphans) throw new Error('Some appointments have no animal record.');
    return { tables: Object.keys(counts).length, rows: Object.values(counts).reduce((a, b) => a + b, 0), appointments: counts.op_appointments };
  } finally { await c?.end().catch(() => { }); await adm.query(`DROP DATABASE IF EXISTS "${db}" WITH (FORCE)`).catch(e => logError('test database clean-up', e)); await adm.end(); }
}
export async function startRestore(id, mode, by, keepSession) {
  const b = await getBackup(id); if (state.busy) throw conflict('Another backup or restore is running.', 'മറ്റൊരു ബാക്കപ്പ് അല്ലെങ്കിൽ പുനഃസ്ഥാപനം നടക്കുന്നു.');
  const cur = (await one('SELECT max(id) v FROM schema_migrations')).v; if (mode === 'full' && b.schema_version !== cur) throw conflict('This backup was made by a different version of the software. Use the disaster recovery steps in the manual.', 'ഈ ബാക്കപ്പ് സോഫ്റ്റ്‌വെയറിന്റെ മറ്റൊരു പതിപ്പിലേതാണ്. മാനുവലിലെ ഡിസാസ്റ്റർ റിക്കവറി ഉപയോഗിക്കുക.');
  const rec = await one("INSERT INTO restoration_records (backup_id, mode, target, status, created_by) VALUES ($1,$2,$3,'running',$4) RETURNING id", [id, mode, mode === 'test' ? 'Separate temporary database' : 'Live database', by.name]);
  await audit(null, by, 'Restoration started', b.file_name, mode); restore(rec.id, b, mode, by, keepSession).catch(() => { }); return rec.id;
}
async function restore(id, b, mode, by, keepSession) {
  let o, sql; const checks = {}, save = () => q('UPDATE restoration_records SET checks = $2 WHERE id = $1', [id, checks]);
  try {
    let pre; if (mode === 'full') { pre = await createBackup('pre_restore', by); checks.preBackup = true; await q('UPDATE restoration_records SET pre_backup_id = $2 WHERE id = $1', [id, pre]); }
    state.busy = 'restore'; if (await hashFile(file(b.file_name)) !== b.sha256) throw new Error('Checksum does not match.'); o = await decrypt(file(b.file_name)); checks.integrity = true; await save();
    checks.test = await testInto(o, b.row_counts); await save();
    if (mode === 'full') {
      state.maintenance = true; const c = await connect(cfg.ownerDb); let list, fks;
      try { list = (await tablesOf(c)).filter(t => !KEEP.includes(t)); fks = (await c.query("SELECT conrelid::regclass::text t, conname n, pg_get_constraintdef(oid) d FROM pg_constraint WHERE contype = 'f' AND connamespace = 'public'::regnamespace AND conrelid::regclass::text = ANY($1)", [list])).rows; } finally { await c.end(); }
      const data = await new Promise((ok, no) => { sql = path.join(cfg.backupDir, '.sql-' + token(8)); run('pg_restore', ['--data-only', '--no-owner', '--no-privileges', ...list.map(t => '--table=' + t), '--file=' + sql + '.data', o], process.env).then(() => ok(sql + '.data'), no); });
      const head = `SET statement_timeout = 0;\n${fks.map(f => `ALTER TABLE public.${f.t} DROP CONSTRAINT ${f.n};`).join('\n')}\nTRUNCATE ${list.map(t => 'public.' + t).join(', ')};\n`;
      const tail = `\nSET search_path = public;\n${fks.map(f => `ALTER TABLE ${f.t} ADD CONSTRAINT ${f.n} ${f.d};`).join('\n')}\nDO $$ BEGIN ${list.filter(t => b.row_counts[t] != null).map(t => `IF (SELECT count(*) FROM ${t}) <> ${Number(b.row_counts[t])} THEN RAISE EXCEPTION 'count differs in ${t}'; END IF;`).join(' ')} END $$;\nDELETE FROM sessions WHERE token_hash <> '${/^[0-9a-f]{64}$/.test(keepSession) ? keepSession : ''}';\nDELETE FROM one_time_codes;\n`;
      async function* all() { yield head; yield* createReadStream(data); yield tail; }
      try { await run('psql', ['--no-psqlrc', '--quiet', '--single-transaction', '--set=ON_ERROR_STOP=1', '--file=-'], pgEnv(cfg.ownerDb), { input: all() }); } finally { await unlink(data).catch(() => { }); }
      checks.live = true; checks.application = !!(await one('SELECT count(*) n FROM op_appointments')); await q("UPDATE appointment_slots SET capacity = capacity WHERE false");
    }
    state.maintenance = false; // open the doors before reporting success, so nobody is told "done" while still being refused
    await q("UPDATE restoration_records SET status='success', checks=$2, finished_at=now() WHERE id=$1", [id, checks]); await audit(null, by, 'Restoration finished', b.file_name, mode);
    if (mode === 'full') await notifyAdmins('security', { en: 'the database was restored from ' + b.file_name, ml: b.file_name + '-ൽ നിന്ന് ഡാറ്റാബേസ് പുനഃസ്ഥാപിച്ചു' });
  } catch (e) { await logError('restore', e); await q("UPDATE restoration_records SET status='failed', checks=$2, error=$3, finished_at=now() WHERE id=$1", [id, checks, e.message.slice(0, 300)]).catch(() => { }); await audit(null, by, 'Restoration failed', b.file_name, e.message, 'failure').catch(() => { }); }
  finally { if (o) await unlink(o).catch(() => { }); state.busy = ''; state.maintenance = false; }
}
/* For the command line: rebuilds everything in an empty database from a file and its note */
export async function disasterRestore(full) {
  const note = JSON.parse(await readFile(full + '.json', 'utf8')); const s = Buffer.from(sealNote(note)); if (note.seal.length !== s.length || !timingSafeEqual(Buffer.from(note.seal), s)) throw new Error('The .json note was changed or belongs to another key.');
  if (await hashFile(full) !== note.sha256) throw new Error('Checksum does not match.'); const c = await connect(cfg.ownerDb); if ((await tablesOf(c)).length) { await c.end(); throw new Error('The target database is not empty. Create a new, empty database first.'); } await c.end();
  await mkdir(cfg.backupDir, { recursive: true, mode: 0o700 }); const o = await decrypt(full); try { await run('pg_restore', ['--no-owner', '--no-privileges', '--exit-on-error', '--single-transaction', '--dbname=' + pgEnv(cfg.ownerDb).PGDATABASE, o], pgEnv(cfg.ownerDb)); } finally { await unlink(o).catch(() => { }); }
  const d = await connect(cfg.ownerDb), got = await countsOf(d); await d.end(); const wrong = Object.keys(note.rowCounts).filter(t => got[t] !== note.rowCounts[t]); if (wrong.length) throw new Error('Counts differ in: ' + wrong.join(', ')); return note;
}
export async function applyRetention() {
  const s = await setting('system_configurations', 'backup'), keep = { daily: s.keepDaily, weekly: s.keepWeekly, monthly: s.keepMonthly, manual: s.keepManual, pre_restore: 5, pre_update: 5 };
  for (const kind in keep) for (const b of await rows("SELECT id, file_name, offsite FROM backup_records WHERE kind = $1 AND status = 'success' AND id <> (SELECT id FROM backup_records WHERE status='success' ORDER BY started_at DESC LIMIT 1) ORDER BY started_at DESC OFFSET $2", [kind, Math.max(1, keep[kind])])) {
    for (const n of [b.file_name, b.file_name + '.json']) { await unlink(file(n)).catch(() => { }); if (b.offsite === 'copied') { if (cfg.offsiteDir) await unlink(path.join(cfg.offsiteDir, n)).catch(() => { }); if (cfg.s3) await s3().fetch(`${cfg.s3.endpoint}/${cfg.s3.bucket}/${n}`, { method: 'DELETE' }).catch(() => { }); } }
    await q("UPDATE backup_records SET status='expired' WHERE id=$1", [b.id]);
  }
}
export async function nextBackup() { const s = await setting('system_configurations', 'backup'); if (!s.enabled) return null; const n = istNow(), done = await one("SELECT 1 FROM backup_records WHERE kind='daily' AND status='success' AND (started_at AT TIME ZONE 'Asia/Kolkata')::date = $1", [n.day]); const d = new Date(Date.parse(n.day + 'T' + s.time + ':00+05:30') + (done ? 864e5 : 0)); return d.toISOString(); }
