/* Website notifications always; email, SMS and WhatsApp only when switched on AND a provider is set up.
   Messages outside the website carry only the reference number, date and status. */
import nodemailer from 'nodemailer';
import { cfg, smsReady, mailReady, waReady } from './config.js';
import { q, one, rows, setting, pool } from './db.js';
import { logError } from './audit.js';
const d = s => s ? s.split('-').reverse().join('-') : '';
const TEXT = { // kind: [English, Malayalam]
  registered: [() => 'Your account is ready. You can now book OP appointments.', () => 'നിങ്ങളുടെ അക്കൗണ്ട് തയ്യാറായി. ഇനി ഒ.പി. ബുക്ക് ചെയ്യാം.'],
  received: [x => `Booking ${x.ref} received. It is not confirmed yet.`, x => `ബുക്കിങ് ${x.ref} ലഭിച്ചു. ഇതുവരെ ഉറപ്പിച്ചിട്ടില്ല.`],
  confirmed: [x => `Booking ${x.ref} is confirmed for ${d(x.day)}, ${x.time} IST.`, x => `ബുക്കിങ് ${x.ref} ഉറപ്പിച്ചു: ${d(x.day)}, ${x.time}.`],
  forwarded: [x => `Booking ${x.ref} has been passed to the concerned officer.`, x => `ബുക്കിങ് ${x.ref} ബന്ധപ്പെട്ട ഉദ്യോഗസ്ഥന് കൈമാറി.`],
  cancelled: [x => `Booking ${x.ref} has been cancelled.`, x => `ബുക്കിങ് ${x.ref} റദ്ദാക്കി.`],
  rejected: [x => `Booking ${x.ref} could not be accepted. Log in to see the reason.`, x => `ബുക്കിങ് ${x.ref} സ്വീകരിക്കാനായില്ല. കാരണം ലോഗിൻ ചെയ്ത് കാണാം.`],
  changed: [x => `Booking ${x.ref} has a new date or time: ${d(x.day)}, ${x.time} IST.`, x => `ബുക്കിങ് ${x.ref}-ന്റെ തീയതിയോ സമയമോ മാറി: ${d(x.day)}, ${x.time}.`],
  completed: [x => `Booking ${x.ref} is completed.`, x => `ബുക്കിങ് ${x.ref} പൂർത്തിയായി.`],
  new_booking: [x => `New booking ${x.ref} received.`, x => `പുതിയ ബുക്കിങ് ${x.ref} ലഭിച്ചു.`],
  assigned: [x => `Booking ${x.ref} was forwarded to you.`, x => `ബുക്കിങ് ${x.ref} നിങ്ങൾക്ക് കൈമാറി.`],
  pending: [x => `${x.n} bookings are waiting for action.`, x => `${x.n} ബുക്കിങ്ങുകൾ നടപടി കാത്തിരിക്കുന്നു.`],
  summary: [x => `Today: ${x.confirmed} confirmed, ${x.pending} pending.`, x => `ഇന്ന്: ഉറപ്പിച്ചത് ${x.confirmed}, ബാക്കി ${x.pending}.`],
  backup_failed: [x => `Backup failed: ${x.what}. Please check Backup Management.`, x => `ബാക്കപ്പ് പരാജയപ്പെട്ടു: ${x.what}. ബാക്കപ്പ് പേജ് പരിശോധിക്കുക.`],
  security: [x => `Security alert: ${x.en}`, x => `സുരക്ഷാ മുന്നറിയിപ്പ്: ${x.ml}`]
};
export const textOf = (kind, data, lang) => TEXT[kind]?.[lang === 'en' ? 0 : 1](data) || kind;
export async function notify(c, type, id, kind, data = {}) {
  const n = await setting('system_configurations', 'notifications', c), chan = ['website'];
  if (n.email && mailReady()) chan.push('email');
  if (type === 'public' || kind === 'security' || kind === 'backup_failed') { if (n.sms && smsReady()) chan.push('sms'); if (type === 'public' && n.whatsapp && waReady()) chan.push('whatsapp'); }
  for (const ch of chan) await c.query('INSERT INTO notifications (recipient_type, recipient_id, kind, data, channel, status, sent_at) VALUES ($1,$2,$3,$4,$5,$6, CASE WHEN $5 = \'website\' THEN now() END)', [type, id, kind, data, ch, ch === 'website' ? 'sent' : 'queued']);
}
export async function notifyStaff(c, perms, kind, data) {
  const l = await rows(`SELECT s.id FROM staff_users s WHERE s.status = 'active' AND s.role_id <> 'super_admin' AND EXISTS (SELECT 1 FROM (SELECT permission_id FROM role_permissions WHERE role_id = s.role_id UNION SELECT permission_id FROM user_permissions WHERE staff_id = s.id AND granted) p
    WHERE p.permission_id = ANY($1) AND NOT EXISTS (SELECT 1 FROM user_permissions x WHERE x.staff_id = s.id AND x.permission_id = p.permission_id AND NOT x.granted))`, [perms], c);
  for (const s of l) await notify(c, 'staff', s.id, kind, data);
}
export async function notifyAdmins(kind, data) { for (const s of await rows("SELECT id FROM staff_users WHERE role_id = 'super_admin' AND status = 'active'")) await notify(pool, 'staff', s.id, kind, data); }

/* ---------- Providers ---------- */
let mailer; const post = async (url, init) => { const r = await fetch(url, { method: 'POST', ...init, signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error('provider answered ' + r.status); };
export async function sendMail(to, subject, text) { if (!mailReady()) throw new Error('email is not set up'); mailer ||= nodemailer.createTransport(cfg.smtp); await mailer.sendMail({ from: cfg.mailFrom, to, subject, text }); }
/* Any SMS company with a web API: the body is a JSON template with {mobile}, {text} and {code} */
export async function sendSms(mobile, text, code = '') {
  if (cfg.sms.mode === 'console') { console.log(`[TEST SMS] ${mobile}: ${text}`); return; }
  if (!smsReady()) throw new Error('SMS is not set up');
  const fill = s => JSON.stringify(s).slice(1, -1), body = cfg.sms.body.replaceAll('{mobile}', fill(mobile)).replaceAll('{text}', fill(text)).replaceAll('{code}', fill(code));
  await post(cfg.sms.url, { headers: { 'Content-Type': 'application/json', ...JSON.parse(cfg.sms.headers) }, body });
}
/* WhatsApp Business Cloud API with an approved template that has one text variable */
const sendWa = (mobile, text, lang) => post(cfg.wa.url, { headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.wa.token }, body: JSON.stringify({ messaging_product: 'whatsapp', to: '91' + mobile, type: 'template', template: { name: cfg.wa.template, language: { code: lang }, components: [{ type: 'body', parameters: [{ type: 'text', text }] }] } }) });
let busy = false;
export async function deliver() {
  if (busy) return; busy = true;
  try {
    for (let i = 0; i < 50; i++) {
      const n = await one("UPDATE notifications SET attempts = attempts + 1, last_error = 'sending' WHERE id = (SELECT id FROM notifications WHERE status = 'queued' AND (attempts = 0 OR created_at < now() - attempts * interval '5 minutes') ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING *"); if (!n) break;
      try {
        const p = n.recipient_type === 'public' ? await one('SELECT mobile, mobile_verified_at v, email, language FROM public_users WHERE id = $1', [n.recipient_id]) : await one("SELECT mobile, now() v, email, 'ml' AS language FROM staff_users WHERE id = $1", [n.recipient_id]);
        const text = textOf(n.kind, n.data, p.language), to = n.channel === 'email' ? p.email : p.v && p.mobile;
        if (!to) { await q("UPDATE notifications SET status = 'skipped', last_error = 'no address' WHERE id = $1", [n.id]); continue; }
        if (n.channel === 'email') await sendMail(to, 'Puzhathi Veterinary Clinic', text + '\n\n' + textOf(n.kind, n.data, p.language === 'en' ? 'ml' : 'en')); else if (n.channel === 'sms') await sendSms(to, text); else await sendWa(to, text, p.language);
        await q("UPDATE notifications SET status = 'sent', sent_at = now(), last_error = '' WHERE id = $1", [n.id]);
      } catch (e) { await q("UPDATE notifications SET last_error = $2, status = CASE WHEN attempts >= 5 THEN 'failed' ELSE 'queued' END WHERE id = $1", [n.id, String(e.message).slice(0, 200)]); if (n.attempts >= 5) logError('notification', e); }
    }
  } finally { busy = false; }
}
