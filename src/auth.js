/* Three separate logins (public, official, admin), sessions, passwords, authenticator codes and login protection */
import { createRequire } from 'node:module';
import { createHmac, randomBytes, randomInt, createHash } from 'node:crypto';
import { hash as argon, verify as argonVerify } from '@node-rs/argon2';
import { cfg, https } from './config.js';
import { q, one, rows, tx, lock, setting } from './db.js';
import { AppError, bad, forbidden, token, sha, mac, same, seal, unseal } from './util.js';
import { audit } from './audit.js';

/* ---------- Passwords: Argon2id ---------- */
const ARGON = { algorithm: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 };
export const hashPassword = p => argon(p.normalize('NFKC'), ARGON);
const DUMMY = await hashPassword(token());          // so that unknown names take as long as known ones
export const checkPassword = async (h, p) => { const ok = await argonVerify(h || DUMMY, String(p).slice(0, 200).normalize('NFKC')); return ok && !!h; };
const common = new Set((createRequire(import.meta.url)('@zxcvbn-ts/language-common').dictionary['passwords-common'] || []).map(s => String(s).toLowerCase()));
if (common.size < 10000) throw new Error('The list of common passwords could not be loaded.');
export async function passwordRules(p, { staff, words = [] } = {}) {
  const min = staff ? 12 : 10, f = 'password';
  if (typeof p !== 'string' || p.length < min) throw bad(`Use at least ${min} characters. A short sentence works well.`, `കുറഞ്ഞത് ${min} അക്ഷരങ്ങൾ വേണം. ഒരു ചെറിയ വാചകം നല്ലതാണ്.`, f);
  if (p.length > 128) throw bad('Use at most 128 characters.', 'പരമാവധി 128 അക്ഷരങ്ങൾ.', f);
  const l = p.toLowerCase(), easy = () => bad('This password is too easy to guess. Please choose another.', 'ഈ പാസ്‌വേഡ് എളുപ്പം ഊഹിക്കാം. മറ്റൊന്ന് തിരഞ്ഞെടുക്കുക.', f);
  if (common.has(l) || common.has(l.replace(/[\d\W_]+$/, '')) && l.length < 14 || /^(.)\1+$/.test(l) || new Set(l).size < 5 || /^(0123456789|1234567890|abcdefghij|qwertyuiop)/.test(l)) throw easy();
  if (words.some(w => w && w.length >= 4 && l.includes(String(w).toLowerCase()))) throw bad('Do not use your name, username or mobile number in the password.', 'പേര്, യൂസർനെയിം, മൊബൈൽ നമ്പർ എന്നിവ പാസ്‌വേഡിൽ ഉപയോഗിക്കരുത്.', f);
  if (cfg.breachCheck) try {   // only the first 5 characters of a hash leave the server
    const h = createHash('sha1').update(p).digest('hex').toUpperCase(), r = await fetch('https://api.pwnedpasswords.com/range/' + h.slice(0, 5), { signal: AbortSignal.timeout(2500), headers: { 'Add-Padding': 'true' } });
    if (r.ok && (await r.text()).split('\n').some(x => { const [s, n] = x.trim().split(':'); return s === h.slice(5) && +n > 0; })) throw easy();
  } catch (e) { if (e instanceof AppError) throw e; }
  return p;
}

/* ---------- Authenticator app codes (RFC 6238) ---------- */
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const newTotp = () => { let s = ''; for (const b of randomBytes(32)) s += B32[b & 31]; return s; };
const b32 = s => { let bits = 0, v = 0; const out = []; for (const ch of s) { v = v << 5 | B32.indexOf(ch); bits += 5; if (bits >= 8) { out.push(v >>> (bits - 8) & 255); bits -= 8; } v &= 0xffff; } return Buffer.from(out); };
export const totpAt = (secret, step) => { const m = Buffer.alloc(8); m.writeBigUInt64BE(BigInt(step)); const h = createHmac('sha1', b32(secret)).update(m).digest(), o = h[19] & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0'); };
export function totpStep(secret, code, last = 0) { const now = Math.floor(Date.now() / 30000); for (const s of [now, now - 1, now + 1]) if (s > last && same(totpAt(secret, s), String(code).replace(/\s/g, ''))) return s; return 0; }
/* Accepts an app code (each works once) or an unused recovery code */
export async function checkMfa(c, staff, code) {
  code = String(code || '').trim();
  if (/^\d{3}\s?\d{3}$/.test(code)) {
    const step = totpStep(unseal('totp', staff.totp_secret), code, staff.totp_last_step); if (!step) return false;
    return (await c.query('UPDATE staff_users SET totp_last_step = $2 WHERE id = $1 AND totp_last_step < $2', [staff.id, step])).rowCount === 1;
  }
  const n = code.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (n.length !== 12) return false;
  return (await c.query('UPDATE staff_recovery_codes SET used_at = now() WHERE staff_id = $1 AND code_hash = $2 AND used_at IS NULL', [staff.id, mac('recovery', staff.id + n)])).rowCount === 1;
}
export async function newRecoveryCodes(c, staffId) {
  await c.query('DELETE FROM staff_recovery_codes WHERE staff_id = $1', [staffId]); const out = [];
  for (let i = 0; i < 8; i++) { let s = ''; for (let k = 0; k < 12; k++) s += B32[randomInt(32)]; out.push(s.match(/.{4}/g).join('-')); await c.query('INSERT INTO staff_recovery_codes (staff_id, code_hash) VALUES ($1,$2)', [staffId, mac('recovery', staffId + s)]); }
  return out;
}

/* ---------- One-time codes and links ---------- */
export async function issueCode(c, purpose, subject, { digits, minutes, data = {} }) {
  await c.query('UPDATE one_time_codes SET used_at = now() WHERE purpose = $1 AND subject = $2 AND used_at IS NULL', [purpose, subject]);
  const code = digits ? String(randomInt(10 ** digits)).padStart(digits, '0') : token();
  const r = await one('INSERT INTO one_time_codes (purpose, subject, code_hash, data, expires_at) VALUES ($1,$2,$3,$4, now() + $5 * interval \'1 minute\') RETURNING id', [purpose, subject, mac(purpose, code), data, minutes], c);
  return { id: r.id, code };
}
export async function useCode(purpose, id, code, { keep, by = 'id' } = {}) {   // wrong tries are counted even when the caller fails later
  const col = by === 'subject' ? 'subject' : 'id';
  const r = await one(`UPDATE one_time_codes SET attempts = attempts + 1 WHERE id = (SELECT id FROM one_time_codes WHERE purpose = $1 AND ${col} = $2 AND used_at IS NULL AND expires_at > now() AND attempts < 5 ORDER BY created_at DESC LIMIT 1) RETURNING *`, [purpose, id]);
  if (!r || !same(r.code_hash, mac(purpose, String(code)))) return null;
  if (!keep && (await q('UPDATE one_time_codes SET used_at = now() WHERE id = $1 AND used_at IS NULL', [r.id])).rowCount !== 1) return null;
  return r;
}
export const findLink = (purpose, code) => one('SELECT * FROM one_time_codes WHERE purpose = $1 AND code_hash = $2 AND used_at IS NULL AND expires_at > now()', [purpose, mac(purpose, String(code))]);

/* ---------- Login protection ---------- */
export const subjectOf = (realm, s) => mac('login', realm + ':' + String(s).toLowerCase()).slice(0, 32);
export const logEvent = (realm, event, subject, userId, r) => q('INSERT INTO login_security_events (realm, event, subject, user_id, ip, agent) VALUES ($1,$2,$3,$4,$5,$6)', [realm, event, subject, userId || null, r.ip, String(r.headers['user-agent'] || '').slice(0, 200)]);
const tooMany = s => new AppError(429, 'TOO_MANY', 'Too many attempts. Please wait and try again.', 'പല തവണ ശ്രമിച്ചു. അൽപ്പം കഴിഞ്ഞ് വീണ്ടും ശ്രമിക്കുക.', { retryAfter: Math.ceil(s) });
/* Same answer for names that exist and names that do not */
export async function guard(realm, subject, r, pow) {
  const f = await one(`SELECT count(*) FILTER (WHERE subject = $2) AS n, max(at) FILTER (WHERE subject = $2) AS last, count(*) FILTER (WHERE ip = $3) AS ip FROM login_security_events
    WHERE event = 'failure' AND at > now() - interval '1 hour' AND realm = $1 AND (ip = $3 OR subject = $2)
      AND (subject <> $2 OR at > coalesce((SELECT max(at) FROM login_security_events WHERE realm = $1 AND subject = $2 AND event = 'success'), '-infinity'))`, [realm, subject, r.ip]);
  if (f.ip >= 150) throw tooMany(900);
  if (f.n >= 5) { const wait = Math.min(2 ** (f.n - 5), 30) * 60 - (Date.now() - f.last) / 1000; if (wait > 0) throw tooMany(wait); }
  if (f.n >= 3 || f.ip >= 10) needPow(pow);
  return f;
}
/* Anti-bot check without any outside company: the browser must solve a small puzzle */
const POW_BITS = 17, spent = new Map();
export const powChallenge = () => { const s = token(12) + '.' + (Date.now() + 5 * 60e3); return { challenge: s + '.' + mac('pow', s).slice(0, 32), bits: POW_BITS }; };
export function needPow(p) {
  const fail = () => new AppError(428, 'PUZZLE', 'Please wait while your browser is checked.', 'ബ്രൗസർ പരിശോധിക്കുന്നു, കാത്തിരിക്കുക.');
  if (!p || typeof p.challenge !== 'string' || !Number.isSafeInteger(p.nonce)) throw fail();
  const [a, t, m] = p.challenge.split('.'); if (!same(m || '', mac('pow', a + '.' + t).slice(0, 32)) || +t < Date.now() || spent.has(a)) throw fail();
  const h = createHash('sha256').update(p.challenge + ':' + p.nonce).digest(); if (h.readUInt32BE(0) >>> (32 - POW_BITS) !== 0) throw fail();
  spent.set(a, +t); if (spent.size > 5000) for (const [k, e] of spent) if (e < Date.now()) spent.delete(k);
}
const hits = new Map(); // simple per-address limit for the whole API
export function rate(key, max, seconds) { const now = Date.now(), h = hits.get(key); if (!h || h.t < now) { hits.set(key, { n: 1, t: now + seconds * 1000 }); if (hits.size > 20000) for (const [k, v] of hits) if (v.t < now) hits.delete(k); return; } if (++h.n > max) throw tooMany((h.t - now) / 1000); }
export const serial = (name, fn) => tx(async c => { await lock(c, name); return fn(c); });

/* ---------- Sessions ---------- */
const name = realm => (https ? '__Host-' : '') + { public: 'pzv_user', official: 'pzv_office', admin: 'pzv_admin', device: 'pzv_device' }[realm];
export const cookieOpts = { path: '/', httpOnly: true, secure: https, sameSite: 'strict' };
export const setCookie = (reply, realm, v, extra = {}) => reply.setCookie(name(realm), v, { ...cookieOpts, ...extra });
export const getCookie = (r, realm) => r.cookies[name(realm)];
export async function startSession(reply, r, realm, userId, mfa) {
  const old = getCookie(r, realm); if (old) await q('DELETE FROM sessions WHERE token_hash = $1', [sha(old)]);
  const t = token(), hours = { public: 24, official: 12, admin: 4 }[realm];
  await q(`INSERT INTO sessions (token_hash, realm, user_id, mfa, expires_at, reauth_at, ip, agent) VALUES ($1,$2,$3,$4, now() + $5 * interval '1 hour', CASE WHEN $4 THEN now() END, $6, $7)`, [sha(t), realm, userId, mfa, hours, r.ip, String(r.headers['user-agent'] || '').slice(0, 200)]);
  setCookie(reply, realm, t); return csrfOf(sha(t));
}
export const csrfOf = h => mac('csrf', h).slice(0, 40);
export const endSessions = (c, userId, except = '') => c.query('DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2', [userId, except]);
export async function permsOf(staff, c) {
  if (staff.role_id === 'super_admin') return new Set((await rows('SELECT id FROM permissions', [], c)).map(x => x.id));
  return new Set((await rows(`SELECT permission_id p FROM role_permissions WHERE role_id = $1 AND permission_id NOT IN (SELECT permission_id FROM user_permissions WHERE staff_id = $2 AND NOT granted)
    UNION SELECT permission_id FROM user_permissions WHERE staff_id = $2 AND granted`, [staff.role_id, staff.id], c)).map(x => x.p));
}
export const staffUsable = s => s && s.status === 'active' && (!s.expires_on || s.expires_on >= new Date(Date.now() + 19800e3).toISOString().slice(0, 10));
const loginAgain = () => new AppError(401, 'LOGIN', 'Please log in again.', 'വീണ്ടും ലോഗിൻ ചെയ്യുക.');
/* Runs before every protected request. Rights are read fresh from the database each time. */
export async function session(r, realm) {
  const t = getCookie(r, realm); if (!t) throw loginAgain(); const h = sha(t);
  const acc = await setting('system_configurations', 'accounts'), idle = { public: acc.publicSessionMinutes, official: acc.staffSessionMinutes, admin: acc.adminSessionMinutes }[realm];
  const s = await one(`UPDATE sessions SET last_seen = now() WHERE token_hash = $1 AND realm = $2 AND expires_at > now() AND last_seen > now() - $3 * interval '1 minute' RETURNING *`, [h, realm, idle]);
  if (!s) throw loginAgain();
  if (!['GET', 'HEAD'].includes(r.method) && !same(r.headers['x-csrf-token'] || '', csrfOf(h))) throw new AppError(403, 'CSRF', 'Please reload the page and try again.', 'പേജ് വീണ്ടും തുറന്ന് ശ്രമിക്കുക.');
  if (realm === 'public') { const u = await one("SELECT * FROM public_users WHERE id = $1 AND status = 'active'", [s.user_id]); if (!u) throw loginAgain(); r.user = u; r.who = { id: u.id, name: u.username, role: 'public', ip: r.ip }; }
  else {
    const u = await one('SELECT s.*, r.name_en role_en, r.name_ml role_ml FROM staff_users s JOIN roles r ON r.id = s.role_id WHERE s.id = $1', [s.user_id]); if (!staffUsable(u) || (realm === 'admin') !== (u.role_id === 'super_admin')) throw loginAgain();
    r.user = u; r.perms = await permsOf(u); r.who = { id: u.staff_code, name: u.full_name, role: u.role_id, ip: r.ip };
  }
  r.session = s; r.csrf = csrfOf(h); r.tokenHash = h;
}
export const allow = (r, ...p) => { if (!p.some(x => r.perms?.has(x))) throw forbidden(); };
/* Sensitive work needs password and authenticator again within the last five minutes */
export const fresh = r => { if (!r.session.reauth_at || Date.now() - r.session.reauth_at > 5 * 60e3) throw new AppError(403, 'REAUTH', 'Please confirm that it is you.', 'ഇത് നിങ്ങൾ തന്നെയാണെന്ന് ഉറപ്പാക്കുക.'); };
export { seal, unseal, audit };
