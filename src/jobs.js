/* Work that runs by itself every minute: messages, scheduled backups, reminders, clean-up */
import { pool, q, one, rows, setting } from './db.js';
import { istNow, dow } from './util.js';
import { createBackup, applyRetention, state } from './backup.js';
import { deliver, notifyStaff, notifyAdmins } from './notify.js';
import { logError } from './audit.js';
import { cfg } from './config.js';
const SYS = { id: '-', name: 'Automatic', role: 'system', ip: '' };
const doneToday = async key => { const d = istNow().day, r = await q(`INSERT INTO system_configurations (key, value) VALUES ('job:' || $1, to_jsonb($2::text)) ON CONFLICT (key) DO UPDATE SET value = excluded.value WHERE system_configurations.value <> excluded.value`, [key, d]); return r.rowCount === 0; };
export async function tick() {
  if (state.maintenance) return; await deliver();
  const c = await pool.connect(); // only one server process does scheduled work
  try {
    if (!(await c.query("SELECT pg_try_advisory_lock(hashtextextended('jobs',0)) ok")).rows[0].ok) return;
    try { await scheduled(); } finally { await c.query("SELECT pg_advisory_unlock(hashtextextended('jobs',0))"); }
  } finally { c.release(); }
}
async function scheduled() {
  const now = istNow(), b = await setting('system_configurations', 'backup'), n = await setting('system_configurations', 'notifications');
  if (b.enabled && now.time >= b.time && !state.busy) {
    const has = (kind, since) => one(`SELECT count(*) FILTER (WHERE status IN ('success','running')) ok, count(*) FILTER (WHERE status = 'failed') bad FROM backup_records WHERE kind = $1 AND (started_at AT TIME ZONE 'Asia/Kolkata')::date >= $2::date`, [kind, since]);
    const due = [['daily', now.day], dow(now.day) === b.weeklyDay && ['weekly', now.day], ['monthly', now.day.slice(0, 8) + '01']].filter(Boolean); let any = false;
    for (const [kind, since] of due) { const h = await has(kind, since); if (!h.ok && h.bad < 3) { any = true; await createBackup(kind, SYS).catch(() => { }); } } if (any) await applyRetention();
  }
  if (now.time >= n.dailySummaryTime && !await doneToday('summary')) {
    const s = await one("SELECT count(*) FILTER (WHERE status = 'CONFIRMED' AND day = $1) confirmed, count(*) FILTER (WHERE status IN ('SUBMITTED','UNDER_REVIEW','SAVED','FORWARDED')) pending FROM op_appointments", [now.day]); await notifyStaff(pool, ['booking.view_all'], 'summary', s);
    await q("DELETE FROM login_security_events WHERE at < now() - ($1 || ' days')::interval", [(await setting('system_configurations', 'retention')).loginEventDays]); await q("DELETE FROM notifications WHERE created_at < now() - ($1 || ' days')::interval", [(await setting('system_configurations', 'retention')).notificationDays]);
    await q('DELETE FROM sessions WHERE expires_at < now()'); await q("DELETE FROM one_time_codes WHERE expires_at < now() - interval '2 days'"); await q('DELETE FROM trusted_devices WHERE expires_at < now()'); await q("DELETE FROM system_errors WHERE at < now() - interval '90 days'");
    const last = await one("SELECT max(finished_at) t FROM backup_records WHERE status = 'success'"); if (b.enabled && last.t && Date.now() - last.t > 36 * 3600e3) await notifyAdmins('backup_failed', { what: 'no backup for 36 hours' });
  }
  if (now.time >= '11:00' && !await doneToday('reminder')) { const p = await one("SELECT count(*) n FROM op_appointments WHERE status IN ('SUBMITTED','UNDER_REVIEW','SAVED','FORWARDED') AND submitted_at < now() - $1 * interval '1 hour'", [n.pendingReminderHours]); if (p.n) await notifyStaff(pool, ['booking.view_all'], 'pending', { n: p.n }); }
}
export async function startJobs() {
  await q("UPDATE backup_records SET status='failed', error='The server stopped during the backup', finished_at=now() WHERE status='running'"); await q("UPDATE restoration_records SET status='failed', error='The server stopped during the restoration', finished_at=now() WHERE status='running'");
  if (cfg.jobs) setInterval(() => tick().catch(e => logError('scheduled work', e)), 60e3).unref();
}
